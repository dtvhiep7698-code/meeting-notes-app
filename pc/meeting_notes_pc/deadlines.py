import re
from datetime import date, timedelta

ENGLISH_DAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
VIETNAMESE_DAYS = {"hai": 0, "ba": 1, "tư": 2, "năm": 3, "sáu": 4, "bảy": 5, "2": 0, "3": 1, "4": 2, "5": 3, "6": 4, "7": 5}
VIETNAMESE_UNITS = ("một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín")
VIETNAMESE_NUMBERS = {
    **{word: number for number, word in enumerate(VIETNAMESE_UNITS, 1)}, "tư": 4, "giêng": 1, "chạp": 12, "mười": 10,
    **{f"mười {word}": 10 + number for number, word in enumerate(VIETNAMESE_UNITS, 1)}, "mười lăm": 15,
    "hai mươi": 20, **{f"hai mươi {word}": 20 + number for number, word in enumerate(VIETNAMESE_UNITS, 1)},
    "hai mươi mốt": 21, "hai mươi tư": 24, "hai mươi lăm": 25, "ba mươi": 30, "ba mươi mốt": 31,
}
SPOKEN_NUMBER = re.compile(rf"\b(ngày|mùng|mồng|tháng) ({'|'.join(sorted(VIETNAMESE_NUMBERS, key=len, reverse=True))})\b")
MONTHS = (
    "january", "february", "march", "april", "may", "june",
    "july", "august", "september", "october", "november", "december",
)
ORDINALS = (
    "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth",
    "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth",
    "twenty first", "twenty second", "twenty third", "twenty fourth", "twenty fifth", "twenty sixth", "twenty seventh", "twenty eighth", "twenty ninth",
    "thirtieth", "thirty first",
)
COUNTS = {"one": 1, "a": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10}
RELATIVE_DAYS = (
    (r"\b(?:the )?day after tomorrow\b|\bngày kia\b", 2),
    (r"\btomorrow\b|\b(?:ngày|sáng|trưa|chiều|tối) mai\b", 1),
    (r"\btoday\b|\btonight\b|\bthis (?:morning|afternoon|evening)\b|\bhôm nay\b|\b(?:chiều|tối) nay\b", 0),
)
ORDINAL = "|".join(sorted(ORDINALS, key=len, reverse=True))
DAY_NUMBER = rf"(?:the )?(?P<day>\d{{1,2}}(?:st|nd|rd|th)?|{ORDINAL})\b"
MONTH = rf"(?P<month>{'|'.join(MONTHS)})"
LONGEST_WAIT_DAYS = 300


def _day_number(text: str) -> int:
    return ORDINALS.index(text) + 1 if text in ORDINALS else int(re.match(r"\d+", text).group())


def _on_or_after(meeting: date, month: int, day: int) -> date | None:
    for year in (meeting.year, meeting.year + 1):
        try:
            found = date(year, month, day)
        except ValueError:
            continue
        if found >= meeting:
            return found if (found - meeting).days <= LONGEST_WAIT_DAYS else None
    return None


def _calendar_dates(text: str, meeting: date) -> set[date | None]:
    found: set[date | None] = set()
    for pattern in (rf"\b{MONTH} {DAY_NUMBER}", rf"\b{DAY_NUMBER} (?:of )?{MONTH}\b"):
        for match in re.finditer(pattern, text):
            found.add(_on_or_after(meeting, MONTHS.index(match["month"]) + 1, _day_number(match["day"])))
    for match in re.finditer(r"\b(?:ngày |mùng |mồng )?(\d{1,2}) tháng (\d{1,2})\b", text):
        found.add(_on_or_after(meeting, int(match[2]), int(match[1])))
    return found


def _relative_dates(text: str, meeting: date) -> set[date | None]:
    found: set[date | None] = set()
    for pattern, days in RELATIVE_DAYS:
        if re.search(pattern, text):
            found.add(meeting + timedelta(days))
            text = re.sub(pattern, " ", text)
    for match in re.finditer(rf"\b(?:in|within) (\d{{1,2}}|{'|'.join(COUNTS)}) (day|week)s?\b", text):
        count = COUNTS.get(match[1]) or int(match[1])
        found.add(meeting + timedelta(count * (7 if match[2] == "week" else 1)))
    return found


def _weekday_date(day: int, which: str, meeting: date) -> date | None:
    monday = meeting - timedelta(meeting.weekday())
    if which == "next week":
        return monday + timedelta(7 + day)
    if which == "this":
        return monday + timedelta(day) if day >= meeting.weekday() else None
    if which == "next":
        return monday + timedelta(7 + day) if day <= meeting.weekday() else None
    return meeting + timedelta((day - meeting.weekday()) % 7) if day != meeting.weekday() else None


def _weekday_dates(text: str, meeting: date) -> set[date | None]:
    found: set[date | None] = set()
    for match in re.finditer(rf"\b(?:(this|next) )?({'|'.join(ENGLISH_DAYS)})( next week| this week)?\b", text):
        which = "next week" if match[3] == " next week" else "this" if match[3] else match[1] or ""
        found.add(_weekday_date(ENGLISH_DAYS.index(match[2]), which, meeting))
    for match in re.finditer(r"\b(?:thứ (hai|ba|tư|năm|sáu|bảy|[2-7])|(chủ nhật))( tuần sau| tuần tới| tuần này| này| tới)?\b", text):
        which = {" tuần sau": "next week", " tuần tới": "next week", " tuần này": "this", " này": "this"}.get(match[3] or "", "")
        found.add(_weekday_date(6 if match[2] else VIETNAMESE_DAYS[match[1]], which, meeting))
    return found


def deadline_date(text: str | None, meeting: date | None) -> str | None:
    if not text or meeting is None:
        return None
    words = " ".join(re.findall(r"\w+", text.casefold()))
    words = SPOKEN_NUMBER.sub(lambda match: f"{match[1]} {VIETNAMESE_NUMBERS[match[2]]}", words)
    found = _calendar_dates(words, meeting) or _relative_dates(words, meeting) | _weekday_dates(words, meeting)
    only = next(iter(found)) if len(found) == 1 else None
    return only.isoformat() if only else None
