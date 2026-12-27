import unittest

from meeting_notes_pc.utterances import Word, build_utterances


class UtteranceTest(unittest.TestCase):
    def test_splits_by_speaker_and_numbers_in_order_of_appearance(self):
        words = [Word(0, 1, " Hello"), Word(1, 2, " there."), Word(2.1, 3, " Hi."), Word(3.2, 4, " Fine.")]
        result = build_utterances(words, [7, 7, 3, 7])
        self.assertEqual([(item["speaker"], item["text"]) for item in result], [(1, "Hello there."), (2, "Hi."), (1, "Fine.")])
        self.assertEqual((result[0]["startMs"], result[0]["endMs"]), (0, 2000))

    def test_word_without_speaker_joins_the_nearest_one(self):
        words = [Word(0, 1, " One"), Word(1.1, 2, " two."), Word(5, 6, " Three"), Word(6.1, 7, " four.")]
        result = build_utterances(words, [4, None, None, 5])
        self.assertEqual([(item["speaker"], item["text"]) for item in result], [(1, "One two."), (2, "Three four.")])

    def test_keeps_text_without_speakers_and_breaks_on_pause(self):
        result = build_utterances([Word(0, 1, " One"), Word(5, 6, " two")], [None, None])
        self.assertEqual([(item["speaker"], item["text"]) for item in result], [(None, "One"), (None, "two")])
