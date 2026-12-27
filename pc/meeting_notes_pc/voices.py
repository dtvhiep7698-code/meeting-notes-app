import numpy as np

SAMPLE_RATE = 16000
FRAME_SAMPLES, HOP_SAMPLES, FFT_SIZE, MEL_BANDS = 400, 160, 512, 80
LOWEST_HZ = 20.0
PRE_EMPHASIS = 0.97


def _mel(hertz):
    return 1127.0 * np.log1p(np.asarray(hertz) / 700.0)


def _mel_filters() -> np.ndarray:
    edges = np.linspace(_mel(LOWEST_HZ), _mel(SAMPLE_RATE / 2), MEL_BANDS + 2)
    bins = _mel(np.arange(FFT_SIZE // 2) * SAMPLE_RATE / FFT_SIZE)
    lower, center, upper = edges[:-2, None], edges[1:-1, None], edges[2:, None]
    weights = np.minimum((bins - lower) / (center - lower), (upper - bins) / (upper - center))
    return np.maximum(weights, 0.0).astype(np.float32)


FILTERS = _mel_filters()
WINDOW = np.hamming(FRAME_SAMPLES).astype(np.float32)


def voice_features(windows: np.ndarray) -> np.ndarray:
    frames = np.lib.stride_tricks.sliding_window_view(windows * 32768.0, FRAME_SAMPLES, axis=-1)[:, ::HOP_SAMPLES]
    frames = frames - frames.mean(axis=-1, keepdims=True)
    previous = np.concatenate([frames[..., :1], frames[..., :-1]], axis=-1)
    spectrum = np.fft.rfft((frames - PRE_EMPHASIS * previous) * WINDOW, FFT_SIZE)[..., :-1]
    power = (spectrum.real**2 + spectrum.imag**2).astype(np.float32)
    features = np.log(np.maximum(power @ FILTERS.T, np.finfo(np.float32).eps))
    return (features - features.mean(axis=1, keepdims=True)).astype(np.float32)
