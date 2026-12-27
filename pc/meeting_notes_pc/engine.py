from pathlib import Path

GEMMA, CLAUDE = "gemma", "claude"
ENGINES = (GEMMA, CLAUDE)


class EngineStore:
    def __init__(self, directory: Path):
        self._file = directory / "notes-engine"

    def load(self) -> str:
        try:
            saved = self._file.read_text("utf-8").strip()
        except (OSError, UnicodeDecodeError):
            return GEMMA
        return saved if saved in ENGINES else GEMMA

    def save(self, engine: str) -> None:
        partial = self._file.with_suffix(".part")
        partial.write_text(engine, "utf-8")
        partial.replace(self._file)
