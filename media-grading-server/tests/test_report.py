"""Tests for the score explanation (DTW path, deduction per segment, pictures).

Run from media-grading-server/:  python -m unittest discover -s tests -v
"""

import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import pose2d, report  # noqa: E402

ELBOW_L = pose2d.FEATURE_NAMES.index("elbow_L")
KNEE_R = pose2d.FEATURE_NAMES.index("knee_R")


def wave(frames: int = 40) -> np.ndarray:
    """(frames, 17) angles: the left elbow swings, everything else is a fixed value."""
    angles = np.tile(np.linspace(20.0, 160.0, pose2d.FEATURE_COUNT), (frames, 1))
    angles[:, ELBOW_L] = 90 + 40 * np.sin(np.linspace(0, 2 * np.pi, frames))
    return angles


def explain(reference: np.ndarray, submission: np.ndarray):
    result, path, weights = pose2d.align_and_score(reference, submission, 15.0)
    seconds_r = np.arange(len(reference)) / 10
    seconds_s = np.arange(len(submission)) / 10
    explained, worst = report.analyse(reference, submission, path, weights, result["score"], seconds_r, seconds_s)
    return result, path, weights, explained, worst


class AlignmentTests(unittest.TestCase):
    def test_path_runs_corner_to_corner_without_going_back(self):
        _, path = pose2d.dtw_alignment(wave(40), wave(55))
        self.assertEqual(path[0], (0, 0))
        self.assertEqual(path[-1], (39, 54))
        for (i0, j0), (i1, j1) in zip(path, path[1:]):
            self.assertIn((i1 - i0, j1 - j0), {(1, 1), (1, 0), (0, 1)})

    def test_distance_is_the_mean_cost_along_the_path(self):
        reference, submission = wave(40), wave(55) + 7.0
        weights = pose2d.movement_weights(reference, submission)
        distance, path = pose2d.dtw_alignment(reference, submission, weights=weights)
        self.assertAlmostEqual(report.step_costs(reference, submission, path, weights).mean(), distance, places=6)
        self.assertEqual(distance, pose2d.dtw_distance(reference, submission, weights=weights))


class AnalyseTests(unittest.TestCase):
    def test_identical_movement_loses_nothing(self):
        _, _, _, explained, _ = explain(wave(), wave())
        self.assertTrue(all(segment["deduction"] == 0 for segment in explained["segments"]))
        self.assertTrue(all(segment["joints"] == [] for segment in explained["segments"]))

    def test_deductions_add_up_to_the_points_lost(self):
        submission = wave()
        submission[:, KNEE_R] += 35.0
        result, _, _, explained, _ = explain(wave(), submission)
        self.assertLess(result["score"], 100)
        total = sum(segment["deduction"] for segment in explained["segments"])
        self.assertAlmostEqual(total, 100 - result["score"], delta=0.05)
        self.assertAlmostEqual(sum(s["share_percent"] for s in explained["segments"]), 100.0, delta=0.5)

    def test_the_segment_with_the_mistake_loses_the_most_and_names_the_joint(self):
        submission = wave(40)
        submission[30:, KNEE_R] += 50.0  # only the last quarter of the movement is wrong
        result, _, _, explained, worst = explain(wave(40), submission)
        segments = explained["segments"]
        self.assertEqual(max(segments, key=lambda s: s["deduction"])["index"], len(segments))
        last = segments[-1]
        self.assertEqual(last["joints"][0]["code"], "knee_R")
        self.assertAlmostEqual(last["joints"][0]["difference_deg"], 50.0, delta=1.0)
        self.assertIn("đầu gối phải", last["reason"])
        self.assertLess(last["student_start_s"], last["student_end_s"])
        self.assertGreaterEqual(worst[-1][1], 30)  # the picture is taken inside the wrong part

    def test_every_segment_is_covered_and_in_time_order(self):
        _, _, _, explained, _ = explain(wave(40), wave(55))
        segments = explained["segments"]
        self.assertEqual(len(segments), report.SEGMENTS)
        starts = [segment["student_start_s"] for segment in segments]
        self.assertEqual(starts, sorted(starts))

    def test_deciding_joints_are_named(self):
        _, _, _, explained, _ = explain(wave(), wave())
        self.assertEqual(explained["deciding_joints"][0]["label"], "góc khuỷu tay trái")


class PictureTests(unittest.TestCase):
    def make_video(self, directory: Path, name: str, frames: int = 130) -> str:  # 40 samples x step 3 = 120 frames
        import cv2

        path = directory / name
        writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"mp4v"), 30.0, (160, 240))
        for index in range(frames):
            frame = np.full((240, 160, 3), 40 + index, dtype=np.uint8)
            writer.write(frame)
        writer.release()
        return str(path)

    def test_a_picture_is_written_even_when_no_person_is_found(self):
        if not pose2d.model_ready():
            self.skipTest("pose model or libraries not installed")
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            video = self.make_video(folder, "v.mp4")
            reference, submission = wave(), wave()
            submission[:, KNEE_R] += 40.0
            result, path, weights = pose2d.align_and_score(reference, submission, 15.0)
            index = np.arange(len(reference))
            report.attach(
                result, reference=reference, submission=submission, path=path, weights=weights,
                reference_index=index, submission_index=index, reference_video=video, submission_video=video,
                reference_sampling=(3, 30.0), submission_sampling=(3, 30.0), report_dir=str(folder / "out"),
            )
            self.assertNotIn("report_error", result)
            segments = result["report"]["segments"]
            self.assertEqual(result["report"]["total_deduction"], round(100 - result["score"], 2))
            for segment in segments:
                self.assertIsNotNone(segment["image"])
                self.assertTrue((folder / "out" / segment["image"]).is_file())

    def test_no_report_dir_means_no_report(self):
        result = {"score": 50.0, "raw_distance": 10.0}
        report.attach(
            result, reference=wave(), submission=wave(), path=[(0, 0)], weights=np.ones(17),
            reference_index=np.arange(40), submission_index=np.arange(40), reference_video="a", submission_video="b",
            reference_sampling=(1, 30.0), submission_sampling=(1, 30.0), report_dir=None,
        )
        self.assertNotIn("report", result)

    def test_a_broken_report_never_fails_the_grade(self):
        result = {"score": 50.0, "raw_distance": 10.0}
        report.attach(
            result, reference=wave(), submission=wave(), path=[], weights=np.ones(17),
            reference_index=np.arange(40), submission_index=np.arange(40), reference_video="a", submission_video="b",
            reference_sampling=(1, 30.0), submission_sampling=(1, 30.0), report_dir="unused",
        )
        self.assertIn("report_error", result)
        self.assertEqual(result["score"], 50.0)


if __name__ == "__main__":
    unittest.main()
