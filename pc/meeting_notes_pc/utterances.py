from bisect import bisect_left
from dataclasses import dataclass

MAX_PAUSE_SECONDS = 2.0
MAX_UTTERANCE_SECONDS = 45.0


@dataclass(frozen=True)
class Word:
    start: float
    end: float
    text: str


def fill_gaps(words: list[Word], speakers: list[int | None]) -> list[int | None]:
    known = [index for index, speaker in enumerate(speakers) if speaker is not None]
    if not known:
        return speakers
    filled: list[int | None] = []
    for index, word in enumerate(words):
        position = bisect_left(known, index)
        near = known[max(0, position - 1) : position + 1]
        filled.append(speakers[min(near, key=lambda other: max(words[other].start - word.end, word.start - words[other].end))])
    return [found if speaker is None else speaker for speaker, found in zip(speakers, filled)]


def build_utterances(words: list[Word], speakers: list[int | None]) -> list[dict]:
    numbers: dict[int, int] = {}
    utterances: list[dict] = []
    for word, found in zip(words, fill_gaps(words, speakers)):
        speaker = None if found is None else numbers.setdefault(found, len(numbers) + 1)
        start_ms, end_ms = round(word.start * 1000), round(word.end * 1000)
        last = utterances[-1] if utterances else None
        is_sentence_over = last is not None and last["text"].rstrip().endswith((".", "?", "!"))
        continues = (
            last is not None
            and last["speaker"] == speaker
            and start_ms - last["endMs"] <= MAX_PAUSE_SECONDS * 1000
            and not (is_sentence_over and end_ms - last["startMs"] > MAX_UTTERANCE_SECONDS * 1000)
        )
        if continues:
            last["text"] += word.text
            last["endMs"] = max(last["endMs"], end_ms)
        else:
            utterances.append({"speaker": speaker, "startMs": start_ms, "endMs": end_ms, "text": word.text})
    return [{**utterance, "text": utterance["text"].strip()} for utterance in utterances if utterance["text"].strip()]
