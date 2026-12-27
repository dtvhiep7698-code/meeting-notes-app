import ctypes
from ctypes import wintypes
from pathlib import Path

CRYPTPROTECT_UI_FORBIDDEN = 0x1


class Blob(ctypes.Structure):
    _fields_ = [("size", wintypes.DWORD), ("data", ctypes.POINTER(ctypes.c_char))]


def _run(function: str, content: bytes) -> bytes:
    source = Blob(len(content), ctypes.cast(ctypes.create_string_buffer(content, len(content)), ctypes.POINTER(ctypes.c_char)))
    target = Blob()
    call = getattr(ctypes.WinDLL("crypt32", use_last_error=True), function)
    if not call(ctypes.byref(source), None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, ctypes.byref(target)):
        raise ctypes.WinError(ctypes.get_last_error())
    try:
        return ctypes.string_at(target.data, target.size)
    finally:
        free = ctypes.windll.kernel32.LocalFree
        free.argtypes = [ctypes.c_void_p]
        free(ctypes.cast(target.data, ctypes.c_void_p))


class ApiKeyStore:
    def __init__(self, directory: Path):
        self._file = directory / "claude-key"

    def load(self) -> str | None:
        try:
            return _run("CryptUnprotectData", self._file.read_bytes()).decode()
        except (OSError, UnicodeDecodeError):
            return None

    def save(self, key: str) -> None:
        partial = self._file.with_suffix(".part")
        partial.write_bytes(_run("CryptProtectData", key.encode()))
        partial.replace(self._file)

    def clear(self) -> None:
        self._file.unlink(missing_ok=True)
