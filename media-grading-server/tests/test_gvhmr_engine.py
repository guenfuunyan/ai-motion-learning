"""Tests for the GVHMR engine glue that need neither WSL nor a GPU.

Run from media-grading-server/:  python -m unittest discover -s tests -v
"""

import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import grading, gvhmr_engine, pose2d  # noqa: E402

FEATURE = {name: index for index, name in enumerate(pose2d.FEATURE_NAMES)}


def smpl_standing(frames: int = 1) -> np.ndarray:
    """(frames, 22, 3) SMPL joints in the GVHMR world frame: +y is UP, arms hang down."""
    joints = np.zeros((frames, 22, 3))
    for joint, position in {
        0: (0, 0.9, 0), 1: (0.1, 0.9, 0), 2: (-0.1, 0.9, 0), 4: (0.1, 0.45, 0), 5: (-0.1, 0.45, 0),
        7: (0.1, 0.05, 0), 8: (-0.1, 0.05, 0), 16: (0.1, 1.4, 0), 17: (-0.1, 1.4, 0),
        18: (0.1, 1.1, 0), 19: (-0.1, 1.1, 0), 20: (0.1, 0.8, 0), 21: (-0.1, 0.8, 0),
    }.items():
        joints[:, joint] = position
    return joints


def features_of(joints: np.ndarray) -> dict[str, float]:
    row = gvhmr_engine.features_from_joints(joints)[0]
    return {name: float(row[index]) for name, index in FEATURE.items()}


class MappingTests(unittest.TestCase):
    def test_standing_skeleton(self):
        f = features_of(smpl_standing())
        for name in ("thigh_vert_L", "thigh_vert_R", "shank_vert_L", "upper_arm_vert_L", "forearm_vert_R"):
            self.assertAlmostEqual(f[name], 0.0, delta=0.5, msg=name)  # segments point down
        for name in ("elbow_L", "elbow_R", "knee_L", "knee_R", "hip_L", "hip_R"):
            self.assertAlmostEqual(f[name], 180.0, delta=0.5, msg=name)  # straight
        # pose2d measures against the downward vertical, so an upright torso is 180 (same for MediaPipe input).
        self.assertAlmostEqual(f["torso_tilt"], 180.0, delta=0.5)
        self.assertAlmostEqual(f["shoulder_L"], 0.0, delta=0.5)  # arm hangs along the torso

    def test_matches_mediapipe_convention(self):
        blaze = np.zeros((1, 33, 3))  # the same standing body written in MediaPipe world axes (+y down)
        for index, (x, y) in {
            pose2d.L_HIP: (0.1, 0), pose2d.R_HIP: (-0.1, 0), pose2d.L_KNEE: (0.1, 0.45), pose2d.R_KNEE: (-0.1, 0.45),
            pose2d.L_ANKLE: (0.1, 0.85), pose2d.R_ANKLE: (-0.1, 0.85), pose2d.L_SHOULDER: (0.1, -0.5),
            pose2d.R_SHOULDER: (-0.1, -0.5), pose2d.L_ELBOW: (0.1, -0.2), pose2d.R_ELBOW: (-0.1, -0.2),
            pose2d.L_WRIST: (0.1, 0.1), pose2d.R_WRIST: (-0.1, 0.1),
        }.items():
            blaze[0, index] = (x, y, 0)
        expected = pose2d.compute_features(blaze, np.ones((1, 33)))
        np.testing.assert_allclose(gvhmr_engine.features_from_joints(smpl_standing()), expected, atol=0.5)

    def test_left_arm_raised_sideways(self):
        joints = smpl_standing()
        joints[:, 18] = (0.4, 1.4, 0)  # left elbow level with the shoulder, pointing out
        joints[:, 20] = (0.7, 1.4, 0)
        f = features_of(joints)
        self.assertAlmostEqual(f["upper_arm_vert_L"], 90.0, delta=0.5)
        self.assertAlmostEqual(f["forearm_vert_L"], 90.0, delta=0.5)
        self.assertAlmostEqual(f["shoulder_L"], 90.0, delta=0.5)
        self.assertAlmostEqual(f["elbow_L"], 180.0, delta=0.5)
        self.assertAlmostEqual(f["upper_arm_vert_R"], 0.0, delta=0.5)  # the other arm is untouched

    def test_left_arm_raised_overhead(self):
        joints = smpl_standing()
        joints[:, 18] = (0.1, 1.7, 0)
        joints[:, 20] = (0.1, 2.0, 0)
        f = features_of(joints)
        self.assertAlmostEqual(f["upper_arm_vert_L"], 180.0, delta=0.5)
        self.assertAlmostEqual(f["shoulder_L"], 180.0, delta=0.5)

    def test_axis_flip_is_what_makes_the_body_upright(self):
        with mock.patch.object(gvhmr_engine, "GVHMR_TO_MEDIAPIPE", np.eye(3)):
            self.assertAlmostEqual(features_of(smpl_standing())["thigh_vert_L"], 180.0, delta=0.5)
        self.assertAlmostEqual(features_of(smpl_standing())["thigh_vert_L"], 0.0, delta=0.5)

    def test_unexpected_joint_shape_is_rejected(self):
        with self.assertRaises(RuntimeError) as context:
            gvhmr_engine.features_from_joints(np.zeros((5, 24, 3)))
        self.assertIn("(5, 24, 3)", str(context.exception))


class WslPathTests(unittest.TestCase):
    def test_drive_path(self):
        self.assertEqual(gvhmr_engine.to_wsl_path("G:\\ai-motion-learning\\media-grading-server\\a.mp4"),
                         "/mnt/g/ai-motion-learning/media-grading-server/a.mp4")

    def test_path_object_with_spaces_and_lowercase_drive(self):
        self.assertEqual(gvhmr_engine.to_wsl_path(Path("c:/Users/Some One/x y.mp4")), "/mnt/c/Users/Some One/x y.mp4")

    def test_relative_path_becomes_absolute(self):
        self.assertTrue(gvhmr_engine.to_wsl_path("data/x.mp4").startswith("/mnt/"))

    def test_unc_path_is_rejected(self):
        with self.assertRaises(pose2d.GradingConfigurationError):
            gvhmr_engine.to_wsl_path("\\\\server\\share\\x.mp4")


def smpl_motion(frames: int, amplitude: float) -> np.ndarray:
    """Standing skeleton whose left arm swings out sideways and back (+y up)."""
    joints = smpl_standing(frames)
    angle = amplitude * np.sin(np.linspace(0, np.pi, frames)) ** 2  # radians
    joints[:, 18, 0] = 0.1 + 0.3 * np.sin(angle)
    joints[:, 18, 1] = 1.4 - 0.3 * np.cos(angle)
    joints[:, 20, 0] = 0.1 + 0.6 * np.sin(angle)
    joints[:, 20, 1] = 1.4 - 0.6 * np.cos(angle)
    return joints


class EngineTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        patcher = mock.patch.dict(os.environ, {"GRADING_ENGINE": "gvhmr", "MEDIA_DATA_DIR": self.directory.name})
        patcher.start()
        self.addCleanup(patcher.stop)
        self.videos = []
        for name in ("a.mp4", "b.mp4"):
            path = Path(self.directory.name) / name
            path.write_bytes(b"not a real video")
            self.videos.append(str(path))
        gvhmr_engine._ready = (-float("inf"), False)

    def test_missing_video_is_an_error(self):
        with self.assertRaises(FileNotFoundError):
            grading.grade_pair(self.videos[0] + ".missing", self.videos[1])

    def test_missing_wsl_is_a_clear_configuration_error(self):
        with mock.patch.object(gvhmr_engine.shutil, "which", return_value=None):
            with self.assertRaises(pose2d.GradingConfigurationError) as context:
                grading.grade_pair(*self.videos)
            self.assertIn("wsl.exe", str(context.exception))
            self.assertFalse(grading.engine_ready())

    def test_missing_checkpoint_is_a_clear_configuration_error(self):
        env = {"GVHMR_CHECKPOINT": "/nowhere/gvhmr.ckpt"}
        with mock.patch.dict(os.environ, env), \
                mock.patch.object(gvhmr_engine.shutil, "which", return_value="wsl.exe"), \
                mock.patch.object(gvhmr_engine, "_wsl_test", side_effect=lambda flag, path: flag != "-f"):
            with self.assertRaises(pose2d.GradingConfigurationError) as context:
                grading.grade_pair(*self.videos)
            self.assertIn("GVHMR_CHECKPOINT", str(context.exception))
            self.assertIn("/nowhere/gvhmr.ckpt", str(context.exception))
            self.assertFalse(grading.engine_ready())

    def test_ready_when_wsl_and_assets_are_reachable(self):
        with mock.patch.object(gvhmr_engine.shutil, "which", return_value="wsl.exe"), \
                mock.patch.object(gvhmr_engine, "_wsl_test", return_value=True):
            self.assertTrue(grading.engine_ready())

    def test_default_checkpoint_lives_in_the_repo(self):
        with mock.patch.dict(os.environ, {"GVHMR_WSL_REPO": "/r", "GVHMR_CHECKPOINT": ""}):
            self.assertEqual(gvhmr_engine._settings()[2], "/r/inputs/checkpoints/gvhmr/gvhmr_siga24_release.ckpt")

    def test_runner_failure_reports_stderr_tail(self):
        failed = subprocess.CompletedProcess([], 1, stdout=b"", stderr=b"x" * 2000 + b"RuntimeError: CUDA is unavailable")
        with mock.patch.object(gvhmr_engine, "check_assets"), mock.patch.object(gvhmr_engine.subprocess, "run", return_value=failed):
            with self.assertRaises(RuntimeError) as context:
                grading.grade_pair(*self.videos)
        message = str(context.exception)
        self.assertIn("exit 1", message)
        self.assertTrue(message.endswith("CUDA is unavailable"))
        self.assertLess(len(message), 480)  # main.py keeps 500 characters of "ErrorType: message"

    def test_runner_timeout_is_reported(self):
        timed_out = subprocess.CompletedProcess([], 124, stdout=b"", stderr=b"")
        with mock.patch.object(gvhmr_engine, "check_assets"), mock.patch.object(gvhmr_engine.subprocess, "run", return_value=timed_out):
            with self.assertRaises(RuntimeError) as context:
                grading.grade_pair(*self.videos)
        self.assertIn("timed out", str(context.exception))

    def test_command_runs_the_runner_inside_wsl(self):
        seen = []

        def fake_run(command, **kwargs):
            seen.append(command)
            return subprocess.CompletedProcess(command, 1, stdout=b"", stderr=b"stop here")

        with mock.patch.object(gvhmr_engine, "check_assets"), mock.patch.object(gvhmr_engine.subprocess, "run", fake_run):
            with self.assertRaises(RuntimeError):
                gvhmr_engine.load_features(self.videos[0])
        command = seen[0]
        self.assertEqual(command[:2], ["wsl.exe", "-e"])
        self.assertIn(gvhmr_engine.DEFAULT_PYTHON, command)
        self.assertIn(gvhmr_engine.to_wsl_path(gvhmr_engine.RUNNER), command)
        self.assertIn(gvhmr_engine.to_wsl_path(self.videos[0]), command)
        self.assertEqual(command[command.index("--static-camera") + 1], "true")

    def test_grades_from_cached_joints_and_runs_gvhmr_once_per_video(self):
        motions = {self.videos[0]: smpl_motion(120, 1.2), self.videos[1]: smpl_motion(120, 0.4)}
        calls = []

        def fake_run(video, output):
            calls.append(str(video))
            output.parent.mkdir(parents=True, exist_ok=True)
            np.savez_compressed(output, joints=motions[str(video)])

        with mock.patch.object(gvhmr_engine, "_run_gvhmr", fake_run):
            same = grading.grade_pair(self.videos[0], self.videos[0])
            different = grading.grade_pair(self.videos[0], self.videos[1])
        self.assertEqual(sorted(calls), sorted(self.videos))  # each video processed once, then served from cache
        self.assertEqual(same["score"], 100.0)
        self.assertEqual(same["raw_distance"], 0.0)
        self.assertLess(different["score"], 100.0)
        self.assertGreater(different["raw_distance"], 1.0)
        self.assertIs(same["is_mock"], False)
        self.assertEqual((same["engine"], same["model"]), ("gvhmr-3d-dtw", "GVHMR"))

    def test_report_replays_both_3d_skeletons_and_marks_the_wrong_arm(self):
        motions = {self.videos[0]: smpl_motion(120, 1.2), self.videos[1]: smpl_motion(120, 0.4)}

        def fake_run(video, output):
            output.parent.mkdir(parents=True, exist_ok=True)
            np.savez_compressed(output, joints=motions[str(video)])

        with mock.patch.object(gvhmr_engine, "_run_gvhmr", fake_run):
            result = grading.grade_pair(self.videos[0], self.videos[1], str(Path(self.directory.name) / "out"))
        motion = result["report"]["motion"]
        steps = len(motion["teacher"])
        self.assertGreater(steps, 10)
        for key in ("student", "teacher_s", "student_s", "bad"):
            self.assertEqual(len(motion[key]), steps)
        self.assertEqual(len(motion["teacher"][0]), 66)
        self.assertEqual(min(motion["teacher"][0][1::3]), 0)  # feet on the floor
        self.assertEqual(motion["teacher_s"], sorted(motion["teacher_s"]))
        red = {tuple(motion["bones"][bone]) for step in motion["bad"] for bone in step}
        self.assertIn((16, 18), red)  # left upper arm
        self.assertNotIn((17, 19), red)  # the right arm did nothing wrong

    def test_display_turns_the_first_frame_towards_the_viewer(self):
        joints = smpl_motion(5, 1.0)
        turned = joints @ np.array([[0.0, 0.0, -1.0], [0.0, 1.0, 0.0], [1.0, 0.0, 0.0]])  # 90 degrees about +y
        for poses in (joints, turned):
            first = np.array(gvhmr_engine._for_display(poses)[0]).reshape(22, 3)
            self.assertGreater(first[16, 0], first[17, 0])  # left shoulder on +x
            self.assertLessEqual(abs(first[16, 2] - first[17, 2]), 1)


if __name__ == "__main__":
    unittest.main()
