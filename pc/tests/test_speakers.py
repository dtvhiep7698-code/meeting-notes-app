import unittest

import numpy as np

from meeting_notes_pc.clustering import find_centers
from meeting_notes_pc.speakers import LOCAL_SPEAKERS, WINDOW_FRAMES, Voices, separate
from meeting_notes_pc.voices import MEL_BANDS, voice_features


class FlatSpace:
    variances = np.full(8, 20.0)

    def project(self, embeddings):
        return embeddings / np.linalg.norm(embeddings, axis=1, keepdims=True) * np.sqrt(20)


def voices_of(speakers):
    noise = np.random.default_rng(1).normal(0, 0.02, (len(speakers), LOCAL_SPEAKERS, 8))
    embeddings = np.full((len(speakers), LOCAL_SPEAKERS, 8), np.nan)
    active = np.zeros((len(speakers), WINDOW_FRAMES, LOCAL_SPEAKERS), np.float32)
    for window, speaker in enumerate(speakers):
        if speaker is not None:
            active[window, :, 0] = 1
            embeddings[window, 0] = np.eye(8)[speaker] + noise[window, 0]
    return Voices(active, embeddings)


class SpeakerTest(unittest.TestCase):
    def test_finds_three_voices_and_who_speaks_when(self):
        activity = separate(voices_of([0] * 30 + [1] * 30 + [2] * 30), FlatSpace(), None)
        found = [activity.speaker_between(second, second + 0.4) for second in (5, 20, 45, 80)]
        self.assertEqual(activity.scores.shape[1], 3)
        self.assertEqual(found[0], found[1])
        self.assertEqual(len(set(found)), 3)

    def test_respects_a_known_count(self):
        voices = voices_of([0] * 30 + [1] * 30 + [2] * 30)
        for count in (1, 2, 3):
            self.assertEqual(separate(voices, FlatSpace(), count).scores.shape[1], count)
        self.assertEqual(len(find_centers(np.eye(8)[:2], FlatSpace(), 5)), 2)

    def test_silence_and_single_window(self):
        silent = separate(voices_of([None] * 3), FlatSpace(), None)
        self.assertIsNone(silent.speaker_between(1, 2))
        self.assertIsNone(silent.speaker_between(500, 501))
        self.assertEqual(separate(voices_of([1]), FlatSpace(), None).speaker_between(1, 2), 0)
        self.assertEqual(separate(voices_of([1]), FlatSpace(), 4).speaker_between(1, 2), 0)

    def test_feature_shape(self):
        features = voice_features(np.random.default_rng(1).normal(0, 0.1, (2, 160000)).astype(np.float32))
        self.assertEqual(features.shape, (2, 998, MEL_BANDS))
        self.assertTrue(np.isfinite(voice_features(np.zeros((1, 160000), np.float32))).all())
