from collections.abc import Callable
from dataclasses import dataclass
from itertools import combinations
from pathlib import Path

import numpy as np
from scipy.optimize import linear_sum_assignment
from scipy.spatial.distance import cdist

from .clustering import VoiceSpace, find_centers
from .voices import SAMPLE_RATE, voice_features

WINDOW_SAMPLES = 10 * SAMPLE_RATE
STEP_SAMPLES = SAMPLE_RATE
WINDOW_FRAMES = 589
FRAME_STEP_SAMPLES, FIRST_FRAME_SAMPLES = 270, 495.5
FRAME_SECONDS = FRAME_STEP_SAMPLES / SAMPLE_RATE
LOCAL_SPEAKERS = 3
MIN_CLEAN_SHARE = 0.2
MIN_VOICE_FRAMES = 3
BATCH_SIZE = 16
POWERSET = np.array(
    [[speaker in group for speaker in range(LOCAL_SPEAKERS)] for size in range(3) for group in combinations(range(LOCAL_SPEAKERS), size)],
    dtype=np.float32,
)


@dataclass(frozen=True)
class SpeakerActivity:
    scores: np.ndarray

    def speaker_between(self, start: float, end: float) -> int | None:
        offset = FIRST_FRAME_SAMPLES / SAMPLE_RATE
        first = max(0, int(np.floor((start - offset) / FRAME_SECONDS + 0.5)))
        last = max(first + 1, int(np.ceil((end - offset) / FRAME_SECONDS + 0.5)))
        totals = self.scores[first:last].sum(axis=0)
        return int(totals.argmax()) if totals.size and totals.max() > 0 else None


def _open(path: Path, providers: list[str]):
    import onnxruntime

    options = onnxruntime.SessionOptions()
    options.log_severity_level = 3
    options.enable_mem_pattern = False
    return onnxruntime.InferenceSession(str(path), options, providers=providers)


def _padded_batches(audio: np.ndarray):
    count = max(1, int(np.ceil((len(audio) - WINDOW_SAMPLES) / STEP_SAMPLES)) + 1)
    for first in range(0, count, BATCH_SIZE):
        windows = np.zeros((BATCH_SIZE, WINDOW_SAMPLES), np.float32)
        size = min(BATCH_SIZE, count - first)
        for index in range(size):
            piece = audio[(first + index) * STEP_SAMPLES:][:WINDOW_SAMPLES]
            windows[index, : len(piece)] = piece
        yield first + size, count, size, windows


def _voice_weights(active: np.ndarray) -> np.ndarray:
    alone = active * (active.sum(axis=2, keepdims=True) == 1)
    is_enough = alone.sum(axis=1, keepdims=True) > MIN_VOICE_FRAMES
    return np.where(is_enough, alone, active).transpose(0, 2, 1).astype(np.float32)


def _assign(active: np.ndarray, embeddings: np.ndarray, centers: np.ndarray, is_unique: bool) -> np.ndarray:
    windows, speakers, size = embeddings.shape
    distances = cdist(embeddings.reshape(-1, size), centers, metric="cosine").reshape(windows, speakers, -1)
    is_silent = active.sum(axis=1) == 0
    distances = np.where(is_silent[..., None] | np.isnan(distances), 3.0, distances)
    if not is_unique:
        return np.where(is_silent, -1, distances.argmin(axis=2))
    assigned = np.full((windows, speakers), -1)
    for window in range(windows):
        rows, columns = linear_sum_assignment(distances[window])
        assigned[window, rows] = columns
    return np.where(is_silent, -1, assigned)


@dataclass(frozen=True)
class Voices:
    active: np.ndarray
    embeddings: np.ndarray


def _listen_on(providers: list[str], audio: np.ndarray, models: Path, on_progress: Callable[[float], None]) -> Voices:
    segmentation, embedding = _open(models / "segmentation.onnx", providers), _open(models / "embedding.onnx", providers)
    actives, embeddings = [], []
    for done, total, size, windows in _padded_batches(audio):
        scores = segmentation.run(None, {"waveform": windows[:, None]})[0]
        active = POWERSET[scores.argmax(axis=2)]
        found = embedding.run(None, {"feats": voice_features(windows), "weights": _voice_weights(active)})[0]
        actives.append(active[:size])
        embeddings.append(found[:size])
        on_progress(done / total)
    return Voices(np.concatenate(actives), np.concatenate(embeddings).astype(np.float64))


def listen(audio: np.ndarray, models: Path, on_progress: Callable[[float], None]) -> Voices:
    from onnxruntime.capi import onnxruntime_pybind11_state as errors

    try:
        return _listen_on(["DmlExecutionProvider", "CPUExecutionProvider"], audio, models, on_progress)
    except (errors.Fail, errors.RuntimeException, errors.EPFail):
        return _listen_on(["CPUExecutionProvider"], audio, models, on_progress)


def separate(voices: Voices, space: VoiceSpace, speaker_count: int | None) -> SpeakerActivity:
    active, embeddings = voices.active, voices.embeddings
    alone = (active * (active.sum(axis=2, keepdims=True) == 1)).sum(axis=1)
    is_usable = np.isfinite(embeddings).all(axis=2) & (np.linalg.norm(embeddings, axis=2) > 0) & (active.sum(axis=1) > 0)
    is_clean = is_usable & (alone >= MIN_CLEAN_SHARE * WINDOW_FRAMES)
    training = embeddings[is_clean if is_clean.any() else is_usable]
    frames = int(np.ceil((len(active) - 1) * STEP_SAMPLES / FRAME_STEP_SAMPLES)) + WINDOW_FRAMES
    if len(training) == 0:
        return SpeakerActivity(np.zeros((frames, 0), np.float32))
    centers = find_centers(training, space, speaker_count)
    assigned = _assign(active, np.where(is_usable[..., None], embeddings, np.nan), centers, is_unique=speaker_count is None)
    scores = np.zeros((frames, len(centers)), np.float32)
    for window, speakers in enumerate(assigned):
        first = round(window * STEP_SAMPLES / FRAME_STEP_SAMPLES)
        for speaker in np.unique(speakers[speakers >= 0]):
            scores[first : first + WINDOW_FRAMES, speaker] += active[window][:, speakers == speaker].max(axis=1)
    return SpeakerActivity(scores)
