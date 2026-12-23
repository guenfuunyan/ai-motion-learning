"""CPU-only tests for the pose grading engine: no model file or video needed.

Run from media-grading-server/:  python -m unittest discover -s tests -v
"""

import os
import sys
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import grading, pose2d  # noqa: E402


def standing_pose(frames: int = 1, left_wrist=(-0.2, 0.1, 0.0)) -> np.ndarray:
    """(frames, 33, 3) skeleton; +y is "down" like MediaPipe world coordinates."""
    pose = np.zeros((frames, 33, 3))
    pose[:, pose2d.L_SHOULDER] = (-0.2, -0.5, 0)
    pose[:, pose2d.R_SHOULDER] = (0.2, -0.5, 0)
    pose[:, pose2d.L_ELBOW] = (-0.2, -0.2, 0)
    pose[:, pose2d.R_ELBOW] = (0.2, -0.2, 0)
    pose[:, pose2d.L_WRIST] = left_wrist
    pose[:, pose2d.R_WRIST] = (0.2, 0.1, 0)
    pose[:, pose2d.L_HIP] = (-0.1, 0, 0)
    pose[:, pose2d.R_HIP] = (0.1, 0, 0)
    pose[:, pose2d.L_KNEE] = (-0.1, 0.45, 0)
    pose[:, pose2d.R_KNEE] = (0.1, 0.45, 0)
    pose[:, pose2d.L_ANKLE] = (-0.1, 0.9, 0)
    pose[:, pose2d.R_ANKLE] = (0.1, 0.9, 0)
    return pose


def names(index: int) -> str:
    return pose2d.FEATURE_NAMES[index]


class FeatureTests(unittest.TestCase):
    def test_straight_arm_and_leg(self):
        features = pose2d.compute_features(standing_pose(), np.ones((1, 33)))[0]
        self.assertAlmostEqual(features[pose2d.FEATURE_NAMES.index("elbow_L")], 180.0, delta=0.5)
        self.assertAlmostEqual(features[pose2d.FEATURE_NAMES.index("knee_R")], 180.0, delta=0.5)
        self.assertAlmostEqual(features[pose2d.FEATURE_NAMES.index("upper_arm_vert_L")], 0.0, delta=0.5)

    def test_bent_elbow_is_90_degrees(self):
        pose = standing_pose(left_wrist=(-0.5, -0.2, 0))  # forearm points sideways
        features = pose2d.compute_features(pose, np.ones((1, 33)))[0]
        self.assertAlmostEqual(features[pose2d.FEATURE_NAMES.index("elbow_L")], 90.0, delta=0.5)
        self.assertAlmostEqual(features[pose2d.FEATURE_NAMES.index("forearm_vert_L")], 90.0, delta=0.5)

    def test_low_visibility_makes_feature_nan(self):
        visibility = np.ones((1, 33))
        visibility[0, pose2d.L_WRIST] = 0.05
        features = pose2d.compute_features(standing_pose(), visibility)[0]
        self.assertTrue(np.isnan(features[pose2d.FEATURE_NAMES.index("elbow_L")]))
        self.assertFalse(np.isnan(features[pose2d.FEATURE_NAMES.index("elbow_R")]))

    def test_size_and_shift_invariant(self):
        base = standing_pose()
        moved = base * 1.7 + np.array([3.0, -2.0, 1.0])
        a = pose2d.compute_features(base, np.ones((1, 33)))
        b = pose2d.compute_features(moved, np.ones((1, 33)))
        np.testing.assert_allclose(a, b, atol=0.05)  # arccos is steep near 180 degrees


def wave(frames: int = 60, amplitude: float = 40.0, phase: float = 0.0) -> np.ndarray:
    t = np.linspace(0, 2 * np.pi, frames)
    sequence = np.full((frames, pose2d.FEATURE_COUNT), 90.0)
    for column in range(pose2d.FEATURE_COUNT):  # every joint angle moves
        sequence[:, column] += amplitude * np.sin(t + phase + 0.3 * column)
    return sequence


class DtwTests(unittest.TestCase):
    def test_identical_sequences_have_zero_distance(self):
        self.assertAlmostEqual(pose2d.dtw_distance(wave(), wave()), 0.0, places=6)

    def test_time_stretched_copy_is_close(self):
        slow = np.repeat(wave(60), 2, axis=0)
        self.assertLess(pose2d.dtw_distance(wave(60), slow), 1.0)

    def test_different_movement_is_far(self):
        self.assertGreater(pose2d.dtw_distance(wave(amplitude=40), wave(amplitude=5)), 8.0)
        self.assertLess(pose2d.dtw_distance(wave(amplitude=40), wave(amplitude=38)), 3.0)

    def test_nan_features_are_ignored_not_fatal(self):
        damaged = wave().copy()
        damaged[:, 3] = np.nan
        self.assertAlmostEqual(pose2d.dtw_distance(wave(), damaged), 0.0, places=6)

    def test_score_mapping(self):
        self.assertEqual(pose2d.score_from_distance(0.0, 15.0), 100.0)
        self.assertLess(pose2d.score_from_distance(10.0, 15.0), pose2d.score_from_distance(5.0, 15.0))
        self.assertGreaterEqual(pose2d.score_from_distance(1e6, 15.0), 0.0)
        with self.assertRaises(pose2d.GradingConfigurationError):
            pose2d.score_from_distance(1.0, 0.0)


def arms_only(amplitude: float = 40.0, frames: int = 60) -> np.ndarray:
    """Only the first four angles move; the other 13 stay at 90 degrees."""
    sequence = np.full((frames, pose2d.FEATURE_COUNT), 90.0)
    sequence[:, :4] += amplitude * np.sin(np.linspace(0, 2 * np.pi, frames))[:, None]
    return sequence


class WeightTests(unittest.TestCase):
    def test_moving_angles_weigh_more_than_still_ones(self):
        weights = pose2d.movement_weights(arms_only(), arms_only())
        self.assertGreater(weights[:4].min(), 10 * weights[4:].max())
        self.assertGreater(weights[4:].min(), 0.0)  # a still joint is never ignored completely

    def test_joint_moving_only_in_the_submission_still_counts(self):
        still = np.full((60, pose2d.FEATURE_COUNT), 90.0)
        weights = pose2d.movement_weights(still, arms_only())
        self.assertGreater(weights[:4].min(), 10 * weights[4:].max())

    def test_nothing_moving_gives_equal_weights(self):
        still = np.full((30, pose2d.FEATURE_COUNT), 90.0)
        np.testing.assert_array_equal(pose2d.movement_weights(still, still), np.ones(pose2d.FEATURE_COUNT))

    def test_standing_still_is_not_rewarded_by_the_joints_that_never_move(self):
        sample, still = arms_only(), np.full((60, pose2d.FEATURE_COUNT), 90.0)
        diluted = pose2d.dtw_distance(sample, still)  # plain mean: 13 of 17 angles match perfectly
        weighted = pose2d.dtw_distance(sample, still, weights=pose2d.movement_weights(sample, still))
        self.assertGreater(weighted, 2.5 * diluted)
        self.assertLess(pose2d.compare_sequences(sample, still, 15.0)["score"], 40.0)

    def test_identical_movement_still_scores_100(self):
        self.assertEqual(pose2d.compare_sequences(arms_only(), arms_only(), 15.0)["score"], 100.0)

    def test_weights_do_not_break_missing_angles(self):
        damaged = arms_only().copy()
        damaged[:, 0] = np.nan
        result = pose2d.compare_sequences(arms_only(), damaged, 15.0)
        self.assertEqual(result["score"], 100.0)


class SequencePrepTests(unittest.TestCase):
    def test_trim_idle_removes_still_ends(self):
        moving = wave(40)
        padded = np.vstack([np.repeat(moving[:1], 15, axis=0), moving, np.repeat(moving[-1:], 15, axis=0)])
        trimmed = pose2d.trim_idle(padded)
        self.assertLess(len(trimmed), len(padded))
        self.assertGreaterEqual(len(trimmed), 38)

    def test_no_person_is_rejected_with_clear_error(self):
        empty = np.full((30, pose2d.FEATURE_COUNT), np.nan)
        with self.assertRaises(pose2d.PoseExtractionError) as context:
            pose2d.clean_sequence(empty, 30, "student")
        self.assertIn("student", str(context.exception))

    def test_short_gap_is_interpolated(self):
        sequence = wave(40).copy()
        sequence[10:13, :] = np.nan
        cleaned = pose2d.clean_sequence(sequence, 40, "reference")
        self.assertFalse(np.isnan(cleaned).any())


class CacheTests(unittest.TestCase):
    def test_cache_checks_content_and_settings(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            video, model = root / "video.mp4", root / "model.task"
            video.write_bytes(b"video-a")
            model.write_bytes(b"model-a")
            features = np.ones((10, pose2d.FEATURE_COUNT))
            with patch.dict(os.environ, {"MEDIA_DATA_DIR": str(root), "POSE_MODEL_PATH": str(model), "POSE_TARGET_FPS": "10"}), \
                    patch.object(pose2d, "extract_raw_features", return_value=(features, 10)) as extraction:
                pose2d.load_features(video)
                cached, sampled = pose2d.load_features(video)
                self.assertEqual(sampled, 10)
                np.testing.assert_array_equal(cached, features)
                self.assertEqual(extraction.call_count, 1)

                old_stat = video.stat()
                video.write_bytes(b"video-b")
                os.utime(video, ns=(old_stat.st_atime_ns, old_stat.st_mtime_ns))
                pose2d.load_features(video)
                self.assertEqual(extraction.call_count, 2)

                old_stat = model.stat()
                model.write_bytes(b"model-b")
                os.utime(model, ns=(old_stat.st_atime_ns, old_stat.st_mtime_ns))
                pose2d.load_features(video)
                self.assertEqual(extraction.call_count, 3)

                with patch.dict(os.environ, {"POSE_TARGET_FPS": "12"}):
                    pose2d.load_features(video)
                self.assertEqual(extraction.call_count, 4)


class AdapterTests(unittest.TestCase):
    def setUp(self):
        self.previous = os.environ.get("GRADING_ENGINE")
        handle, self.video = tempfile.mkstemp(suffix=".mp4")
        os.close(handle)

    def tearDown(self):
        Path(self.video).unlink(missing_ok=True)
        if self.previous is None:
            os.environ.pop("GRADING_ENGINE", None)
        else:
            os.environ["GRADING_ENGINE"] = self.previous

    def test_mock_engine_is_flagged_as_mock(self):
        os.environ["GRADING_ENGINE"] = "mock"
        result = grading.grade_pair(self.video, self.video)
        self.assertTrue(result["is_mock"])

    def test_unknown_engine_is_an_error(self):
        os.environ["GRADING_ENGINE"] = "magic"
        with self.assertRaises(pose2d.GradingConfigurationError):
            grading.grade_pair(self.video, self.video)

    def test_missing_video_is_an_error(self):
        os.environ["GRADING_ENGINE"] = "pose2d"
        with self.assertRaises(FileNotFoundError):
            grading.grade_pair(self.video + ".missing", self.video)


if __name__ == "__main__":
    unittest.main()
