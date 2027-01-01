import unittest
from datetime import date

from meeting_notes_pc.deadlines import deadline_date

THURSDAY = date(2026, 12, 24)
CASES = {
    "today": "2026-12-24", "by the end of today": "2026-12-24", "tonight": "2026-12-24", "hôm nay": "2026-12-24",
    "tomorrow evening": "2026-12-25", "sáng mai": "2026-12-25", "the day after tomorrow": "2026-12-26", "ngày kia": "2026-12-26",
    "by next Wednesday": "2026-12-30", "before next Tuesday": "2026-12-29", "next Thursday": "2026-12-31", "next Friday": None,
    "this Friday": "2026-12-25", "this Monday": None, "by Friday": "2026-12-25", "Monday": "2026-12-28", "Thursday": None,
    "Friday next week": "2027-01-01", "Friday this week": "2026-12-25",
    "trước thứ Ba tuần sau": "2026-12-29", "thứ Sáu này": "2026-12-25", "thứ 6 tuần sau": "2027-01-01", "chủ nhật": "2026-12-27", "thứ Hai": "2026-12-28",
    "by January eighth": "2027-01-08", "January 8th": "2027-01-08", "January 8, 2027": "2027-01-08", "the 15th of January": "2027-01-15",
    "the twenty eighth of January": "2027-01-28", "January twenty-eighth": "2027-01-28", "ngày 5 tháng 1": "2027-01-05", "December 24": "2026-12-24",
    "ngày mười lăm tháng một": "2027-01-15", "trước ngày hai mươi mốt tháng giêng": "2027-01-21", "mùng năm tháng hai": "2027-02-05",
    "ngày ba mươi tháng tư": "2027-04-30", "ngày ba mươi tháng hai": None, "cuối tháng một": None, "ngày mười lăm": None,
    "December 1st": None, "February 30": None, "Friday, January 8th": "2027-01-08",
    "in two weeks": "2027-01-07", "within 3 days": "2026-12-27",
    "Monday or Tuesday": None, "before the release": None, "soon": None, "the end of January": None, "in January 2027": None, "chị Mai": None, "": None,
}


class DeadlineTest(unittest.TestCase):
    def test_reads_clear_deadlines_and_leaves_unclear_ones_empty(self):
        for text, expected in CASES.items():
            with self.subTest(text):
                self.assertEqual(deadline_date(text, THURSDAY), expected)

    def test_unknown_meeting_date_or_text(self):
        self.assertIsNone(deadline_date("today", None))
        self.assertIsNone(deadline_date(None, THURSDAY))

    def test_next_weekday_early_in_the_week_is_unclear(self):
        self.assertIsNone(deadline_date("next Friday", date(2026, 12, 21)))
        self.assertEqual(deadline_date("next Monday", date(2026, 12, 21)), "2026-12-28")


if __name__ == "__main__":
    unittest.main()
