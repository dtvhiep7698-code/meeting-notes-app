import gc
import os
import sys
from collections.abc import Callable
from pathlib import Path

from .clustering import VoiceSpace
from .paths import home
from .speakers import listen, separate
from .utterances import Word, build_utterances
from .voices import SAMPLE_RATE

LANGUAGES = ("en", "vi")
SPEECH_SHARE = 0.4


def _add_cuda_libraries() -> None:
    root = Path(sys.prefix) / "Lib" / "site-packages" / "nvidia"
    folders = [str(folder) for folder in root.glob("*/bin")]
    os.environ["PATH"] = os.pathsep.join([*folders, os.environ["PATH"]])


def _load_model():
    from faster_whisper import WhisperModel

    path = str(home() / "models" / "whisper-turbo")
    try:
        return WhisperModel(path, device="cuda", compute_type="int8_float16", local_files_only=True)
    except (RuntimeError, ValueError):
        return WhisperModel(path, device="cpu", compute_type="int8", local_files_only=True)


def _transcribe_words(audio, on_progress: Callable[[float], None]) -> tuple[str, list[Word]]:
    from faster_whisper import BatchedInferencePipeline

    model = _load_model()
    _, _, probabilities = model.detect_language(audio, vad_filter=True, language_detection_segments=4)
    language = max(LANGUAGES, key=lambda code: dict(probabilities).get(code, 0.0))
    duration = max(len(audio) / SAMPLE_RATE, 1.0)
    segments, _ = BatchedInferencePipeline(model).transcribe(
        audio, language=language, batch_size=8, beam_size=5, word_timestamps=True, vad_filter=True,
    )
    words: list[Word] = []
    for segment in segments:
        words.extend(Word(word.start, word.end, word.word) for word in segment.words or [])
        on_progress(float(min(segment.end / duration, 1.0)))
    return language, words


def transcribe(path: Path, speaker_count: int | None, on_progress: Callable[[float], None]) -> dict:
    _add_cuda_libraries()
    from faster_whisper import decode_audio

    audio = decode_audio(str(path), sampling_rate=SAMPLE_RATE)
    language, words = _transcribe_words(audio, lambda value: on_progress(value * SPEECH_SHARE))
    gc.collect()
    speakers: list[int | None] = []
    if words:
        models = home() / "models" / "voices"
        voices = listen(audio, models, lambda value: on_progress(SPEECH_SHARE + value * (1 - SPEECH_SHARE)))
        activity = separate(voices, VoiceSpace(models), speaker_count)
        speakers = [activity.speaker_between(word.start, word.end) for word in words]
    return {
        "language": language,
        "durationMs": round(len(audio) / SAMPLE_RATE * 1000),
        "segments": build_utterances(words, speakers),
    }
