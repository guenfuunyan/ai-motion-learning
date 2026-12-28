"""Optional 3D grading engine: GVHMR (WSL2 + GPU) -> SMPL joints -> pose2d angle features -> DTW.

GVHMR recovers a gravity-aligned 3D SMPL body from a video.  Its 22 joints are mapped onto the
BlazePose indices that ``pose2d.compute_features`` expects, so everything after feature extraction
(cleaning, banded DTW, ``score = 100 * exp(-distance / POSE_SCORE_SCALE)``) is the pose2d code.

Enable with ``GRADING_ENGINE=gvhmr``.  GVHMR itself runs inside WSL2 (``app/gvhmr_runner.py``); the
Windows server starts it with ``wsl.exe`` and caches the joints of every video it has processed.
"""

from __future__ import annotations

import hashlib
import math
import os
import shutil
import subprocess
import tempfile
import threading
import time
from pathlib import Path, PureWindowsPath
from typing import Any

import numpy as np

from app import pose2d, report
from app.pose2d import GradingConfigurationError

ENGINE_NAME = "gvhmr-3d-dtw"
MODEL_NAME = "GVHMR"
RUNNER = Path(__file__).resolve().parent / "gvhmr_runner.py"

DEFAULT_REPO = "/home/dumbe/gvhmr-work/GVHMR"
DEFAULT_PYTHON = "/home/dumbe/gvhmr-work/venv/bin/python"
CHECKPOINT_IN_REPO = "inputs/checkpoints/gvhmr/gvhmr_siga24_release.ckpt"
STDERR_TAIL_CHARS = 400  # main.py cuts error_summary at 500 characters, prefix included
READY_TTL_SECONDS = 30.0

# SMPL joint index -> BlazePose landmark index (SMPL 0 is the pelvis and has no counterpart).
SMPL_TO_BLAZEPOSE = {
    1: pose2d.L_HIP, 2: pose2d.R_HIP,
    4: pose2d.L_KNEE, 5: pose2d.R_KNEE,
    7: pose2d.L_ANKLE, 8: pose2d.R_ANKLE,
    16: pose2d.L_SHOULDER, 17: pose2d.R_SHOULDER,
    18: pose2d.L_ELBOW, 19: pose2d.R_ELBOW,
    20: pose2d.L_WRIST, 21: pose2d.R_WRIST,
}
SMPL_JOINT_COUNT = 22

# GVHMR's world frame is gravity aligned with +y UP (tools/demo/demo.py puts the ground at min y).
# pose2d expects MediaPipe world axes, where +y points DOWN.  Rows of this matrix give the MediaPipe
# (x, y, z) from the GVHMR (x, y, z); if the output ever turns out to be z-up use
# [[1, 0, 0], [0, 0, -1], [0, 1, 0]] instead.  Angles do not care about the mirror flip.
GVHMR_TO_MEDIAPIPE = np.diag([1.0, -1.0, 1.0])

# 3D replay in the report: SMPL bones, and which of them turn red for a differing angle.
SMPL_BONES = [
    (0, 3), (3, 6), (6, 9), (9, 12), (12, 15),
    (0, 1), (1, 4), (4, 7), (7, 10), (0, 2), (2, 5), (5, 8), (8, 11),
    (9, 13), (13, 16), (16, 18), (18, 20), (9, 14), (14, 17), (17, 19), (19, 21),
]
SPINE_BONES = (0, 1, 2)
MOTION_MAX_STEPS = 300
MOTION_BAD_DEGREES = 15.0  # smaller differences are not worth painting red

_GVHMR_LOCK = threading.Lock()  # one GPU job at a time
_ready: tuple[float, bool] = (-math.inf, False)  # (monotonic time of last check, result)


# --------------------------------------------------------------------------- settings
def _env(name: str, default: str) -> str:
    return os.getenv(name, "").strip() or default


def _settings() -> tuple[str, str, str, str, int]:
    """(repo, python, checkpoint, static_camera 'true'/'false', timeout seconds)."""
    repo = _env("GVHMR_WSL_REPO", DEFAULT_REPO)
    python = _env("GVHMR_WSL_PYTHON", DEFAULT_PYTHON)
    checkpoint = _env("GVHMR_CHECKPOINT", f"{repo}/{CHECKPOINT_IN_REPO}")
    static_camera = "false" if _env("GVHMR_STATIC_CAMERA", "true").lower() == "false" else "true"
    try:
        timeout = int(_env("GVHMR_TIMEOUT_SECONDS", "1800"))
    except ValueError:
        timeout = 0
    if timeout < 60:
        raise GradingConfigurationError("GVHMR_TIMEOUT_SECONDS must be an integer >= 60")
    return repo, python, checkpoint, static_camera, timeout


def to_wsl_path(path: str | Path) -> str:
    """Map a Windows drive path to its WSL mount: G:\\a\\b -> /mnt/g/a/b."""
    windows = PureWindowsPath(os.path.abspath(path))
    if len(windows.drive) != 2:
        raise GradingConfigurationError(f"Cannot map {path} into WSL: only drive-letter paths (G:\\...) are supported")
    return "/".join(["/mnt", windows.drive[0].lower(), *windows.parts[1:]])


def _wsl_test(flag: str, path: str) -> bool:
    try:
        return subprocess.run(["wsl.exe", "-e", "test", flag, path], capture_output=True, timeout=30).returncode == 0
    except subprocess.TimeoutExpired:
        return False


def check_assets() -> None:
    """Raise GradingConfigurationError unless WSL, the GVHMR repo/Python and the checkpoint are reachable."""
    if shutil.which("wsl.exe") is None:
        raise GradingConfigurationError("wsl.exe not found: the gvhmr engine needs Windows with WSL2 (see README, 'GVHMR engine')")
    repo, python, checkpoint, _, _ = _settings()
    for flag, path, name in (("-d", repo, "GVHMR_WSL_REPO"), ("-x", python, "GVHMR_WSL_PYTHON"), ("-f", checkpoint, "GVHMR_CHECKPOINT")):
        if not _wsl_test(flag, path):
            raise GradingConfigurationError(f"{name} not found inside WSL: {path} (is WSL running? see README, 'GVHMR engine')")


def model_ready() -> bool:
    """Cheap readiness check for /health; the result is reused for READY_TTL_SECONDS."""
    global _ready
    if time.monotonic() - _ready[0] > READY_TTL_SECONDS:
        try:
            check_assets()
            ok = True
        except GradingConfigurationError:
            ok = False
        _ready = (time.monotonic(), ok)
    return _ready[1]


# ------------------------------------------------------------------- joints -> features
def features_from_joints(joints: np.ndarray) -> np.ndarray:
    """(n, 22, 3) SMPL joints in the GVHMR world frame -> (n, 17) pose2d angle features."""
    if joints.ndim != 3 or joints.shape[1:] != (SMPL_JOINT_COUNT, 3):
        raise RuntimeError(f"Unexpected GVHMR joint output shape {joints.shape}; expected (frames, {SMPL_JOINT_COUNT}, 3)")
    world = np.zeros((len(joints), 33, 3))
    world[:, list(SMPL_TO_BLAZEPOSE.values())] = joints[:, list(SMPL_TO_BLAZEPOSE)] @ GVHMR_TO_MEDIAPIPE.T
    return pose2d.compute_features(world, np.ones((len(joints), 33)))


def _frame_step(video: Path, frames: int) -> int:
    """Keep every n-th GVHMR frame so the sequence runs at about POSE_TARGET_FPS, like pose2d."""
    import cv2

    target_fps, _, max_frames = pose2d._decode_settings()
    capture = cv2.VideoCapture(str(video))
    fps = capture.get(cv2.CAP_PROP_FPS)
    capture.release()
    if not math.isfinite(fps) or fps < 1:
        fps = 30.0
    return max(1, round(fps / target_fps), math.ceil(frames / max_frames))


# -------------------------------------------------------------- running GVHMR in WSL
def _cache_file(video_path: Path) -> Path:
    stat = video_path.stat()
    _, _, checkpoint, static_camera, _ = _settings()
    key = "|".join(str(part) for part in (video_path.name, stat.st_size, stat.st_mtime_ns, checkpoint, static_camera, "v1"))
    digest = hashlib.sha1(key.encode()).hexdigest()[:16]
    data_dir = Path(os.getenv("MEDIA_DATA_DIR", "./data")).resolve()
    return data_dir / "gvhmr-cache" / f"{video_path.stem}-{digest}.npz"


def _run_gvhmr(video: Path, output: Path) -> None:
    """Run the runner inside WSL (killed by ``timeout`` after GVHMR_TIMEOUT_SECONDS) and write ``output``."""
    check_assets()
    repo, python, checkpoint, static_camera, timeout = _settings()
    output.parent.mkdir(parents=True, exist_ok=True)
    partial = output.with_suffix(".tmp.npz")
    partial.unlink(missing_ok=True)
    with tempfile.TemporaryDirectory(prefix="work-", dir=output.parent, ignore_cleanup_errors=True) as work:
        command = [
            "wsl.exe", "-e", "timeout", "-k", "30", str(timeout), python, to_wsl_path(RUNNER),
            "--gvhmr-repo", repo, "--video", to_wsl_path(video), "--checkpoint", checkpoint,
            "--output-root", to_wsl_path(work), "--output-pose", to_wsl_path(partial),
            "--static-camera", static_camera,
        ]
        try:
            done = subprocess.run(command, capture_output=True, timeout=timeout + 120)
        except subprocess.TimeoutExpired as error:
            raise RuntimeError(f"GVHMR did not finish within {timeout}s (GVHMR_TIMEOUT_SECONDS)") from error
    if done.returncode == 124:
        raise RuntimeError(f"GVHMR timed out after {timeout}s (GVHMR_TIMEOUT_SECONDS)")
    if done.returncode != 0 or not partial.is_file():
        text = (done.stderr.decode("utf-8", "replace").strip() or done.stdout.decode("utf-8", "replace").strip()).replace("\x00", "")
        raise RuntimeError(f"GVHMR runner failed (exit {done.returncode}): {text[-STDERR_TAIL_CHARS:]}")
    partial.replace(output)


def load_joints(video_path: str | Path) -> np.ndarray:
    """Cached extraction: GVHMR runs once per video, so the teacher video is reused for every submission."""
    path = Path(video_path)
    cache = _cache_file(path)
    if not cache.is_file():
        _run_gvhmr(path, cache)
    with np.load(cache, allow_pickle=False) as data:
        joints = data["joints"]
    return joints[:: _frame_step(path, len(joints))]


def load_features(video_path: str | Path) -> tuple[np.ndarray, int]:
    joints = load_joints(video_path)
    return features_from_joints(joints), len(joints)


def video_sampling(video_path: str | Path) -> tuple[int, float]:
    """(step, fps) ``load_features`` used for this video; sample k is video frame k * step."""
    import cv2

    path = Path(video_path)
    with np.load(_cache_file(path), allow_pickle=False) as data:
        frames = len(data["joints"])
    capture = cv2.VideoCapture(str(path))
    fps = capture.get(cv2.CAP_PROP_FPS)
    capture.release()
    return _frame_step(path, frames), (fps if math.isfinite(fps) and fps >= 1 else 30.0)


def _bad_bones(feature: str) -> list[int]:
    """Indexes in SMPL_BONES of the limbs that make this angle."""
    if feature == "torso_tilt":
        return list(SPINE_BONES)
    smpl = {landmark: joint for joint, landmark in SMPL_TO_BLAZEPOSE.items()}
    bones = [(smpl[a], smpl[b]) for a, b in report.JOINTS[feature][1]]
    return [SMPL_BONES.index(bone) for bone in bones if bone in SMPL_BONES]


def _for_display(joints: np.ndarray) -> list[list[int]]:
    """(n, 22, 3) metres -> flat centimetres: pelvis over the origin, feet on the floor, first frame facing +z."""
    poses = joints.astype(float)
    poses[:, :, [0, 2]] -= poses[:, :1, [0, 2]]
    poses[:, :, 1] -= poses[:, :, 1].min(axis=1, keepdims=True)
    left = poses[0, 1] - poses[0, 2] + poses[0, 16] - poses[0, 17]
    yaw = math.atan2(left[2], left[0])
    cos, sin = math.cos(yaw), math.sin(yaw)
    x, z = poses[:, :, 0].copy(), poses[:, :, 2].copy()
    poses[:, :, 0], poses[:, :, 2] = cos * x + sin * z, cos * z - sin * x
    return np.rint(poses * 100).astype(int).reshape(len(poses), -1).tolist()


def motion_3d(
    reference_joints: np.ndarray, submission_joints: np.ndarray, path: list[tuple[int, int]],
    reference: np.ndarray, submission: np.ndarray, weights: np.ndarray,
    reference_seconds: np.ndarray, submission_seconds: np.ndarray,
) -> dict[str, Any]:
    """Both 3D skeletons along the DTW path the score was computed on.  Every argument but ``path`` is per cleaned row."""
    picks = np.unique(np.linspace(0, len(path) - 1, min(len(path), MOTION_MAX_STEPS)).round().astype(int))
    pairs = [path[k] for k in picks]
    rows, cols = [i for i, _ in pairs], [j for _, j in pairs]
    bad = [
        sorted({
            bone
            for joint in report._compare_joints(reference[i], submission[j], weights)
            if joint["difference_deg"] >= MOTION_BAD_DEGREES
            for bone in _bad_bones(joint["code"])
        })
        for i, j in pairs
    ]
    return {
        "bones": [list(bone) for bone in SMPL_BONES],
        "teacher": _for_display(reference_joints[rows]),
        "student": _for_display(submission_joints[cols]),
        "teacher_s": [round(float(reference_seconds[i]), 2) for i in rows],
        "student_s": [round(float(submission_seconds[j]), 2) for j in cols],
        "bad": bad,
    }


def grade_pair(reference_video_path: str, student_video_path: str, report_dir: str | None = None) -> dict[str, Any]:
    for video in (reference_video_path, student_video_path):
        if not Path(video).is_file():
            raise FileNotFoundError(f"Video not found: {video}")
    scale = float(os.getenv("POSE_SCORE_SCALE", "15"))
    with _GVHMR_LOCK:
        reference_raw, reference_sampled = load_features(reference_video_path)
        submission_raw, submission_sampled = load_features(student_video_path)
    reference, reference_index = pose2d.clean_sequence_indexed(reference_raw, reference_sampled, "reference")
    submission, submission_index = pose2d.clean_sequence_indexed(submission_raw, submission_sampled, "student")
    result, path, weights = pose2d.align_and_score(reference, submission, scale)
    result.update({"is_mock": False, "engine": ENGINE_NAME, "model": MODEL_NAME, "score_scale_degrees": scale})
    if report_dir:
        reference_sampling, submission_sampling = video_sampling(reference_video_path), video_sampling(student_video_path)
        report.attach(
            result, reference=reference, submission=submission, path=path, weights=weights,
            reference_index=reference_index, submission_index=submission_index,
            reference_video=reference_video_path, submission_video=student_video_path,
            reference_sampling=reference_sampling, submission_sampling=submission_sampling,
            report_dir=report_dir,
        )
        if "report" in result:
            try:
                result["report"]["motion"] = motion_3d(
                    load_joints(reference_video_path)[reference_index], load_joints(student_video_path)[submission_index],
                    path, reference, submission, weights,
                    reference_index * reference_sampling[0] / reference_sampling[1],
                    submission_index * submission_sampling[0] / submission_sampling[1],
                )
            except Exception as error:  # the replay is optional; keep the grade and the report
                result["report"]["motion_error"] = f"{type(error).__name__}: {error}"[:200]
    return result
