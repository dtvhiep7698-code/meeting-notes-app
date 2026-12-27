import ctypes
from collections.abc import Iterator
from contextlib import contextmanager

ES_SYSTEM_REQUIRED, ES_CONTINUOUS = 0x1, 0x80000000


@contextmanager
def keep_awake() -> Iterator[None]:
    ctypes.windll.kernel32.SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED)
    try:
        yield
    finally:
        ctypes.windll.kernel32.SetThreadExecutionState(ES_CONTINUOUS)
