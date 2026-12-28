"""Real (non-mock) grading engine: MediaPipe pose landmarks -> joint angles -> banded DTW.

Pipeline for one reference/student pair:

1. Sample each video at ``POSE_TARGET_FPS`` and run the MediaPipe Pose Landmarker (CPU).
   The world landmarks (metres, hip-centred) are used, so the result does not depend on
   how far the person stands from the camera.
2. Convert every frame to 17 joint-angle features (degrees): elbow/shoulder/hip/knee
   flexion, limb elevation against the vertical and torso tilt.  Angles are invariant to
   translation and body size, which is what a "same movement" comparison needs.
3. Smooth, fill short detection gaps, trim idle frames at the start/end.
4. Align the two sequences with Sakoe-Chiba banded DTW and take the mean absolute angle
   difference along the path as ``raw_distance`` (degrees).  The mean is weighted by how
   much each angle moves in the two videos, so joints that stay still do not dilute it.
5. ``score = 100 * exp(-raw_distance / POSE_SCORE_SCALE)`` so identical movement -> 100.

This is a technical similarity score, **not** the 3D GVHMR pipeline described in the
course brief (that one needs licensed SMPL/checkpoint assets that are not in the repo).
Calibrate ``POSE_SCORE_SCALE`` against teacher-reviewed examples before using it as a grade.
"""

from __future__ import annotations

import hashlib
import logging
import math
import os
import tempfile
import threading
import warnings
from zipfile import BadZipFile
from importlib.metadata import version
from pathlib import Path
from typing import Any

import numpy as np

ENGINE_NAME = "mediapipe-pose-dtw"
_LOGGER = logging.getLogger("uvicorn.error")
_CACHE_VERSION = "2"

# MediaPipe BlazePose landmark indices.
L_SHOULDER, R_SHOULDER = 11, 12
L_ELBOW, R_ELBOW = 13, 14
L_WRIST, R_WRIST = 15, 16
L_HIP, R_HIP = 23, 24
L_KNEE, R_KNEE = 25, 26
L_ANKLE, R_ANKLE = 27, 28

FEATURE_NAMES = (
    "elbow_L", "elbow_R", "shoulder_L", "shoulder_R", "hip_L", "hip_R", "knee_L", "knee_R",
    "upper_arm_vert_L", "upper_arm_vert_R", "forearm_vert_L", "forearm_vert_R",
    "thigh_vert_L", "thigh_vert_R", "shank_vert_L", "shank_vert_R", "torso_tilt",
)
FEATURE_COUNT = len(FEATURE_NAMES)

MIN_VISIBILITY = 0.3        # a feature is unusable when one of its landmarks is less visible
MIN_FEATURES_PER_FRAME = 10  # a frame needs at least this many usable features
MIN_USABLE_FRAMES = 8
MIN_DETECTION_RATIO = 0.3    # share of sampled frames in which a person must be found
MAX_GAP_FRAMES = 5           # longest detection gap that is interpolated
NO_OVERLAP_PENALTY = 60.0    # degrees; cost when two frames share no usable feature
MIN_WEIGHT_RATIO = 0.05      # a joint that never moves still weighs 5% of the most moving one

_GRADE_LOCK = threading.Lock()  # one CPU-heavy pose job at a time


class GradingConfigurationError(RuntimeError):
    """The pose model or a required library is missing."""


class PoseExtractionError(ValueError):
    """A video has no usable pose (unreadable, no person, too few frames)."""


# --------------------------------------------------------------------------- features
def _angle_at(a: np.ndarray, b: np.ndarray, c: np.ndarray) -> np.ndarray:
    """Angle in degrees at ``b`` between segments b->a and b->c; arrays are (n, 3)."""
    v1, v2 = a - b, c - b
    denominator = np.linalg.norm(v1, axis=1) * np.linalg.norm(v2, axis=1) + 1e-9
    cosine = np.clip(np.sum(v1 * v2, axis=1) / denominator, -1.0, 1.0)
    return np.degrees(np.arccos(cosine))


_VERTICAL = np.array([0.0, 1.0, 0.0])


def _vertical_angle(start: np.ndarray, end: np.ndarray) -> np.ndarray:
    """Angle in degrees between the segment start->end and the vertical axis."""
    vector = end - start
    cosine = np.clip(vector @ _VERTICAL / (np.linalg.norm(vector, axis=1) + 1e-9), -1.0, 1.0)
    return np.degrees(np.arccos(cosine))


def compute_features(world: np.ndarray, visibility: np.ndarray) -> np.ndarray:
    """Return an (n, FEATURE_COUNT) angle matrix; unusable features are NaN.

    ``world`` is (n, 33, 3) and ``visibility`` is (n, 33); rows without a detected
    person must already be NaN.
    """
    p = world.astype(np.float64)
    v = visibility.astype(np.float64)
    mid_shoulder = (p[:, L_SHOULDER] + p[:, R_SHOULDER]) / 2
    mid_hip = (p[:, L_HIP] + p[:, R_HIP]) / 2

    columns: list[np.ndarray] = []
    used: list[tuple[int, ...]] = []

    def add(values: np.ndarray, *joints: int) -> None:
        columns.append(values)
        used.append(joints)

    for shoulder, elbow, wrist in ((L_SHOULDER, L_ELBOW, L_WRIST), (R_SHOULDER, R_ELBOW, R_WRIST)):
        add(_angle_at(p[:, shoulder], p[:, elbow], p[:, wrist]), shoulder, elbow, wrist)
    for shoulder, elbow, hip in ((L_SHOULDER, L_ELBOW, L_HIP), (R_SHOULDER, R_ELBOW, R_HIP)):
        add(_angle_at(p[:, elbow], p[:, shoulder], p[:, hip]), shoulder, elbow, hip)
    for shoulder, hip, knee in ((L_SHOULDER, L_HIP, L_KNEE), (R_SHOULDER, R_HIP, R_KNEE)):
        add(_angle_at(p[:, shoulder], p[:, hip], p[:, knee]), shoulder, hip, knee)
    for hip, knee, ankle in ((L_HIP, L_KNEE, L_ANKLE), (R_HIP, R_KNEE, R_ANKLE)):
        add(_angle_at(p[:, hip], p[:, knee], p[:, ankle]), hip, knee, ankle)
    for shoulder, elbow in ((L_SHOULDER, L_ELBOW), (R_SHOULDER, R_ELBOW)):
        add(_vertical_angle(p[:, shoulder], p[:, elbow]), shoulder, elbow)
    for elbow, wrist in ((L_ELBOW, L_WRIST), (R_ELBOW, R_WRIST)):
        add(_vertical_angle(p[:, elbow], p[:, wrist]), elbow, wrist)
    for hip, knee in ((L_HIP, L_KNEE), (R_HIP, R_KNEE)):
        add(_vertical_angle(p[:, hip], p[:, knee]), hip, knee)
    for knee, ankle in ((L_KNEE, L_ANKLE), (R_KNEE, R_ANKLE)):
        add(_vertical_angle(p[:, knee], p[:, ankle]), knee, ankle)
    add(_vertical_angle(mid_hip, mid_shoulder), L_SHOULDER, R_SHOULDER, L_HIP, R_HIP)

    features = np.stack(columns, axis=1)
    for index, joints in enumerate(used):
        weakest = v[:, list(joints)].min(axis=1)
        features[weakest < MIN_VISIBILITY, index] = np.nan
    return features


# ------------------------------------------------------------------- video extraction
def _decode_settings() -> tuple[float, int, int]:
    target_fps = float(os.getenv("POSE_TARGET_FPS", "10"))
    max_side = int(os.getenv("POSE_MAX_SIDE", "640"))
    max_frames = int(os.getenv("POSE_MAX_FRAMES", "900"))
    if target_fps <= 0 or max_side < 160 or max_frames < MIN_USABLE_FRAMES:
        raise GradingConfigurationError("POSE_TARGET_FPS, POSE_MAX_SIDE or POSE_MAX_FRAMES is out of range")
    return target_fps, max_side, max_frames


def sampling_step(fps: float, total_frames: int, target_fps: float, max_frames: int) -> int:
    """Every n-th video frame is analysed so the sequence runs at about ``target_fps``."""
    step = max(1, int(round(fps / target_fps)))
    if total_frames > 0 and total_frames / step > max_frames:
        step = math.ceil(total_frames / max_frames)
    return step


def video_sampling(video_path: str | Path) -> tuple[int, float]:
    """(step, fps) the pose2d engine used for this video; sample k is video frame k * step."""
    import cv2

    target_fps, _, max_frames = _decode_settings()
    capture = cv2.VideoCapture(str(video_path))
    try:
        fps = capture.get(cv2.CAP_PROP_FPS)
        total = int(capture.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    finally:
        capture.release()
    if not math.isfinite(fps) or fps < 1:
        fps = 30.0
    return sampling_step(fps, total, target_fps, max_frames), fps


def model_path() -> Path:
    configured = os.getenv("POSE_MODEL_PATH", "").strip()
    path = Path(configured) if configured else Path(__file__).resolve().parent.parent / "models" / "pose_landmarker_full.task"
    return path.expanduser().resolve()


def model_ready() -> bool:
    try:
        import cv2  # noqa: F401
        import mediapipe  # noqa: F401
    except ImportError:
        return False
    return model_path().is_file()


def extract_raw_features(video_path: str | Path) -> tuple[np.ndarray, int]:
    """Run pose estimation; return (features with NaN gaps, number of sampled frames)."""
    try:
        import cv2
        import mediapipe as mp
        from mediapipe.tasks.python import BaseOptions, vision
    except ImportError as error:
        raise GradingConfigurationError(
            "Missing pose libraries; run 'pip install -r requirements.txt' in the media server venv"
        ) from error
    model = model_path()
    if not model.is_file():
        raise GradingConfigurationError(
            f"Pose model not found at {model}; download pose_landmarker_full.task (see README) or set POSE_MODEL_PATH"
        )
    target_fps, max_side, max_frames = _decode_settings()

    capture = cv2.VideoCapture(str(video_path))
    if not capture.isOpened():
        raise PoseExtractionError("Cannot open the video file")
    world_rows: list[np.ndarray] = []
    visibility_rows: list[np.ndarray] = []
    empty_world = np.full((33, 3), np.nan)
    empty_visibility = np.zeros(33)
    try:
        fps = capture.get(cv2.CAP_PROP_FPS)
        if not math.isfinite(fps) or fps < 1:
            fps = 30.0
        total = int(capture.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        step = sampling_step(fps, total, target_fps, max_frames)
        options = vision.PoseLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=str(model)),
            running_mode=vision.RunningMode.VIDEO,
            num_poses=1,
            min_pose_detection_confidence=0.5,
            min_pose_presence_confidence=0.5,
            min_tracking_confidence=0.5,
        )
        with vision.PoseLandmarker.create_from_options(options) as landmarker:
            index, last_timestamp = 0, -1
            while len(world_rows) < max_frames:
                if index % step:
                    if not capture.grab():
                        break
                    index += 1
                    continue
                ok, frame = capture.read()
                if not ok:
                    break
                height, width = frame.shape[:2]
                scale = max_side / max(height, width)
                if scale < 1:
                    frame = cv2.resize(frame, (round(width * scale), round(height * scale)), interpolation=cv2.INTER_AREA)
                rgb = np.ascontiguousarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
                timestamp = max(int(index * 1000.0 / fps), last_timestamp + 1)
                last_timestamp = timestamp
                result = landmarker.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb), timestamp)
                if result.pose_world_landmarks:
                    landmarks = result.pose_world_landmarks[0]
                    world_rows.append(np.array([[q.x, q.y, q.z] for q in landmarks]))
                    visibility_rows.append(np.array([q.visibility for q in landmarks]))
                else:
                    world_rows.append(empty_world)
                    visibility_rows.append(empty_visibility)
                index += 1
    finally:
        capture.release()
    if not world_rows:
        raise PoseExtractionError("The video has no readable frames")
    features = compute_features(np.stack(world_rows), np.stack(visibility_rows))
    return features, len(world_rows)


def _cache_file(video_path: Path) -> Path:
    import cv2

    model = model_path()
    if not model.is_file():
        raise GradingConfigurationError(f"Pose model not found at {model}")
    with video_path.open("rb") as video:
        video_digest = hashlib.file_digest(video, "sha256").hexdigest()
    with model.open("rb") as model_file:
        model_digest = hashlib.file_digest(model_file, "sha256").hexdigest()
    key = repr((video_path.name, video_digest, model_digest, _decode_settings(),
                version("mediapipe"), cv2.__version__, np.__version__, FEATURE_NAMES,
                MIN_VISIBILITY, _CACHE_VERSION))
    digest = hashlib.sha256(key.encode()).hexdigest()[:24]
    data_dir = Path(os.getenv("MEDIA_DATA_DIR", "./data")).resolve()
    return data_dir / "pose-cache" / f"{video_path.stem}-{digest}.npz"


def load_features(video_path: str | Path) -> tuple[np.ndarray, int]:
    """Cached extraction: the teacher video is reused for every student submission."""
    path = Path(video_path)
    cache = _cache_file(path)
    if cache.is_file():
        try:
            with np.load(cache, allow_pickle=False) as data:
                features = data["features"]
                sampled = int(data["sampled"].item())
                if (data["key"].item() != cache.name or features.shape != (sampled, FEATURE_COUNT)
                        or not 0 < sampled <= _decode_settings()[2] or features.dtype.kind != "f"
                        or np.isinf(features).any()):
                    raise ValueError("Invalid pose cache")
                _LOGGER.info("Pose cache hit: %s", path.name)
                return features, sampled
        except (OSError, ValueError, KeyError, EOFError, BadZipFile):
            _LOGGER.warning("Invalid pose cache; recalculating: %s", path.name)
    _LOGGER.info("Pose cache miss: %s", path.name)
    features, sampled = extract_raw_features(path)
    if _cache_file(path) != cache:
        raise PoseExtractionError("Video or pose model changed during extraction")
    temporary = None
    try:
        cache.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=cache.parent, suffix=".npz", delete=False) as output:
            temporary = Path(output.name)
            np.savez_compressed(output, features=features, sampled=sampled, key=cache.name)
        temporary.replace(cache)
    except OSError:
        pass  # cache is an optimisation only
    finally:
        if temporary is not None:
            try:
                temporary.unlink(missing_ok=True)
            except OSError:
                pass
    return features, sampled


# --------------------------------------------------------------------- sequence prep
def clean_sequence(features: np.ndarray, sampled: int, label: str) -> np.ndarray:
    """Fill short gaps, smooth, drop unusable frames and trim idle ends."""
    return clean_sequence_indexed(features, sampled, label)[0]


def clean_sequence_indexed(features: np.ndarray, sampled: int, label: str) -> tuple[np.ndarray, np.ndarray]:
    """Like ``clean_sequence`` but also returns, for every kept row, its index among the sampled frames."""
    usable_rows = np.sum(~np.isnan(features), axis=1) >= MIN_FEATURES_PER_FRAME
    detected = int(usable_rows.sum())
    if sampled <= 0 or detected / sampled < MIN_DETECTION_RATIO or detected < MIN_USABLE_FRAMES:
        raise PoseExtractionError(
            f"Could not detect a person clearly in the {label} video "
            f"(usable in {detected}/{sampled} sampled frames); film the full body, well lit"
        )
    cleaned = features.copy()
    positions = np.arange(len(cleaned))
    for column in range(cleaned.shape[1]):
        values = cleaned[:, column]
        valid = ~np.isnan(values)
        if valid.sum() < 2:
            continue
        filled = np.interp(positions, positions[valid], values[valid])
        # Only gaps up to MAX_GAP_FRAMES are filled; longer ones stay NaN.
        gap_start = None
        for index in range(len(values) + 1):
            missing = index < len(values) and not valid[index]
            if missing and gap_start is None:
                gap_start = index
            elif not missing and gap_start is not None:
                if index - gap_start <= MAX_GAP_FRAMES and gap_start > 0 and index < len(values):
                    values[gap_start:index] = filled[gap_start:index]
                gap_start = None
    keep = np.sum(~np.isnan(cleaned), axis=1) >= MIN_FEATURES_PER_FRAME
    sample_index = np.flatnonzero(keep)
    cleaned = cleaned[keep]
    if len(cleaned) < MIN_USABLE_FRAMES:
        raise PoseExtractionError(f"Too few usable frames in the {label} video")
    # 3-frame moving average on the available values.
    padded = np.pad(cleaned, ((1, 1), (0, 0)), mode="edge")
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)  # all-NaN columns stay NaN
        smoothed = np.nanmean(np.stack((padded[:-2], padded[1:-1], padded[2:])), axis=0)
    kept = _idle_trim(smoothed)
    return smoothed[kept], sample_index[kept]


def trim_idle(sequence: np.ndarray, padding: int = 2) -> np.ndarray:
    """Drop still frames before the first and after the last movement."""
    return sequence[_idle_trim(sequence, padding)]


def _idle_trim(sequence: np.ndarray, padding: int = 2) -> slice:
    if len(sequence) < MIN_USABLE_FRAMES + 2 * padding:
        return slice(None)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        motion = np.nanmean(np.abs(np.diff(sequence, axis=0)), axis=1)
    motion = np.nan_to_num(motion, nan=0.0)
    kernel = np.ones(3) / 3
    motion = np.convolve(motion, kernel, mode="same")
    threshold = max(0.5, 0.2 * float(np.percentile(motion, 75)))
    active = np.flatnonzero(motion > threshold)
    if active.size == 0:
        return slice(None)
    start = max(int(active[0]) - padding, 0)
    stop = min(int(active[-1]) + 1 + padding, len(sequence))
    return slice(start, stop) if stop - start >= MIN_USABLE_FRAMES else slice(None)


# ------------------------------------------------------------------------------ DTW
def movement_weights(reference: np.ndarray, submission: np.ndarray) -> np.ndarray:
    """Weight of every joint angle = how much it moves in either video (std over time, degrees).

    A plain mean over the 17 angles lets the joints that stay still in both videos pull the
    score up (about half of them in a typical exercise).  Weighting by movement makes the
    joints the exercise is about decide the score, while a joint that is still in the sample
    but moves in the submission (or the other way round) is still counted.
    """
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)  # all-NaN columns
        spread = np.maximum(np.nanstd(reference, axis=0), np.nanstd(submission, axis=0))
    spread = np.nan_to_num(spread)
    if spread.max() <= 0:
        return np.ones_like(spread)
    return np.maximum(spread, MIN_WEIGHT_RATIO * spread.max())


def frame_cost_matrix(reference: np.ndarray, submission: np.ndarray, weights: np.ndarray | None = None) -> np.ndarray:
    """Weighted mean absolute angle difference (degrees) between every frame pair."""
    weights = np.ones(reference.shape[1]) if weights is None else weights
    total = np.zeros((len(reference), len(submission)), dtype=np.float64)
    count = np.zeros_like(total)
    for column in range(reference.shape[1]):
        a, b = reference[:, column], submission[:, column]
        both = (~np.isnan(a))[:, None] & (~np.isnan(b))[None, :]
        difference = np.abs(np.nan_to_num(a)[:, None] - np.nan_to_num(b)[None, :])
        total += np.where(both, difference, 0.0) * weights[column]
        count += both * weights[column]
    with np.errstate(divide="ignore", invalid="ignore"):
        cost = np.where(count > 0, total / np.maximum(count, 1e-12), NO_OVERLAP_PENALTY)
    return cost


def dtw_distance(
    reference: np.ndarray, submission: np.ndarray, band_ratio: float = 0.25, weights: np.ndarray | None = None
) -> float:
    """Sakoe-Chiba banded DTW; returns the mean frame cost along the best path (degrees)."""
    return dtw_alignment(reference, submission, band_ratio, weights)[0]


def dtw_alignment(
    reference: np.ndarray, submission: np.ndarray, band_ratio: float = 0.25, weights: np.ndarray | None = None
) -> tuple[float, list[tuple[int, int]]]:
    """Banded DTW: (mean frame cost in degrees, best path as (reference_row, submission_row) pairs)."""
    n, m = len(reference), len(submission)
    if n == 0 or m == 0:
        raise ValueError("Pose sequences cannot be empty")
    cost = frame_cost_matrix(reference, submission, weights)
    band = max(abs(n - m), int(math.ceil(max(n, m) * band_ratio)), 1)
    came_from = np.zeros((n, m + 1), dtype=np.int8)  # 0 diagonal, 1 reference step only, 2 submission step only
    inf = math.inf
    previous_cost = [inf] * (m + 1)
    previous_length = [0] * (m + 1)
    previous_cost[0] = 0.0
    for i in range(n):
        current_cost = [inf] * (m + 1)
        current_length = [0] * (m + 1)
        row = cost[i]
        for j in range(max(0, i - band), min(m, i + band + 1)):
            diagonal, up, left = previous_cost[j], previous_cost[j + 1], current_cost[j]
            if diagonal <= up and diagonal <= left:
                best, length = diagonal, previous_length[j]
            elif up <= left:
                best, length, came_from[i, j + 1] = up, previous_length[j + 1], 1
            else:
                best, length, came_from[i, j + 1] = left, current_length[j], 2
            current_cost[j + 1] = best + float(row[j])
            current_length[j + 1] = length + 1
        previous_cost, previous_length = current_cost, current_length
    if previous_length[m] == 0 or not math.isfinite(previous_cost[m]):
        raise ValueError("Could not align the pose sequences")
    path, i, j = [], n - 1, m - 1
    while i >= 0 and j >= 0:
        path.append((i, j))
        move = came_from[i, j + 1]
        i, j = (i - 1, j - 1) if move == 0 else (i - 1, j) if move == 1 else (i, j - 1)
    path.reverse()
    return previous_cost[m] / previous_length[m], path


def score_from_distance(distance: float, scale: float) -> float:
    if not math.isfinite(scale) or scale <= 0:
        raise GradingConfigurationError("POSE_SCORE_SCALE must be a positive finite number")
    return max(0.0, min(100.0, 100.0 * math.exp(-distance / scale)))


def compare_sequences(reference: np.ndarray, submission: np.ndarray, scale: float) -> dict[str, Any]:
    return align_and_score(reference, submission, scale)[0]


def align_and_score(
    reference: np.ndarray, submission: np.ndarray, scale: float
) -> tuple[dict[str, Any], list[tuple[int, int]], np.ndarray]:
    """The result dict plus what ``app.report`` needs to explain it: the DTW path and the joint weights."""
    weights = movement_weights(reference, submission)
    distance, path = dtw_alignment(reference, submission, weights=weights)
    result = {
        "score": round(score_from_distance(distance, scale), 2),
        "raw_distance": round(distance, 4),
        "reference_frames": int(len(reference)),
        "submission_frames": int(len(submission)),
    }
    return result, path, weights


def grade_pair(reference_video_path: str, student_video_path: str, report_dir: str | None = None) -> dict[str, Any]:
    for video in (reference_video_path, student_video_path):
        if not Path(video).is_file():
            raise FileNotFoundError(f"Video not found: {video}")
    scale = float(os.getenv("POSE_SCORE_SCALE", "15"))
    with _GRADE_LOCK:
        reference_raw, reference_sampled = load_features(reference_video_path)
        submission_raw, submission_sampled = load_features(student_video_path)
    reference, reference_index = clean_sequence_indexed(reference_raw, reference_sampled, "reference")
    submission, submission_index = clean_sequence_indexed(submission_raw, submission_sampled, "student")
    result, path, weights = align_and_score(reference, submission, scale)
    result.update({"is_mock": False, "engine": ENGINE_NAME, "score_scale_degrees": scale})
    from app import report  # imported here: app.report itself needs this module

    report.attach(
        result, reference=reference, submission=submission, path=path, weights=weights,
        reference_index=reference_index, submission_index=submission_index,
        reference_video=reference_video_path, submission_video=student_video_path,
        reference_sampling=video_sampling(reference_video_path), submission_sampling=video_sampling(student_video_path),
        report_dir=report_dir,
    )
    return result
