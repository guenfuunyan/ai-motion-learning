"""Explains a grade: how many points each part of the movement lost, why, and a picture of it.

``pose2d.grade_pair`` / ``gvhmr_engine.grade_pair`` turn two videos into joint-angle sequences and a
DTW alignment; ``score = 100 * exp(-distance / scale)``.  This module only *explains* that result:

* The DTW path gives one cost (weighted mean angle difference, degrees) per aligned frame pair.
  The path is cut into ``SEGMENTS`` parts along the student's timeline and the points lost
  (``100 - score``) are shared between the parts in proportion to their cost, so the parts always add up
  to the total deduction.
* In every part the worst frame pair is compared joint by joint: which angles differ the most,
  and by how many degrees.
* For that frame pair a picture is drawn, teacher frame next to student frame, each with a stick figure
  (MediaPipe pose landmarks of that frame) and the offending limbs in red.  The picture is only an
  illustration: the score itself comes from the engine's angle features.
"""

from __future__ import annotations

from contextlib import ExitStack
from pathlib import Path
from typing import Any

import numpy as np

from app import pose2d

REPORT_VERSION = 1
SEGMENTS = 4
TOP_JOINTS = 3
MIN_JOINT_DIFFERENCE = 5.0  # degrees; smaller differences are not worth naming
PANEL_HEIGHT = 420
DETECT_SIDE = 960  # the person is searched in the frame at (at most) this size, not in the small panel
HEADER_HEIGHT = 30
MIN_DRAW_VISIBILITY = 0.3

_SIDE = {"L": "trái", "R": "phải"}
_LANDMARKS = {"L": (pose2d.L_SHOULDER, pose2d.L_ELBOW, pose2d.L_WRIST, pose2d.L_HIP, pose2d.L_KNEE, pose2d.L_ANKLE),
              "R": (pose2d.R_SHOULDER, pose2d.R_ELBOW, pose2d.R_WRIST, pose2d.R_HIP, pose2d.R_KNEE, pose2d.R_ANKLE)}


def _joint_table() -> dict[str, tuple[str, tuple[tuple[int, int], ...]]]:
    """feature name -> (Vietnamese description, the bones that make the angle)."""
    table: dict[str, tuple[str, tuple[tuple[int, int], ...]]] = {}
    for side, name in _SIDE.items():
        shoulder, elbow, wrist, hip, knee, ankle = _LANDMARKS[side]
        table[f"elbow_{side}"] = (f"góc khuỷu tay {name}", ((shoulder, elbow), (elbow, wrist)))
        table[f"shoulder_{side}"] = (f"góc nâng cánh tay {name} (khớp vai)", ((shoulder, elbow), (shoulder, hip)))
        table[f"hip_{side}"] = (f"góc gập hông {name}", ((shoulder, hip), (hip, knee)))
        table[f"knee_{side}"] = (f"góc đầu gối {name}", ((hip, knee), (knee, ankle)))
        table[f"upper_arm_vert_{side}"] = (f"độ nghiêng cánh tay trên {name} so với phương thẳng đứng", ((shoulder, elbow),))
        table[f"forearm_vert_{side}"] = (f"độ nghiêng cẳng tay {name} so với phương thẳng đứng", ((elbow, wrist),))
        table[f"thigh_vert_{side}"] = (f"độ nghiêng đùi {name} so với phương thẳng đứng", ((hip, knee),))
        table[f"shank_vert_{side}"] = (f"độ nghiêng cẳng chân {name} so với phương thẳng đứng", ((knee, ankle),))
    table["torso_tilt"] = (
        "độ nghiêng thân người so với phương thẳng đứng",
        ((pose2d.L_SHOULDER, pose2d.L_HIP), (pose2d.R_SHOULDER, pose2d.R_HIP)),
    )
    return table


JOINTS = _joint_table()
assert set(JOINTS) == set(pose2d.FEATURE_NAMES)


# ---------------------------------------------------------------------------- numbers
def step_costs(reference: np.ndarray, submission: np.ndarray, path: list[tuple[int, int]], weights: np.ndarray) -> np.ndarray:
    """Cost (weighted mean angle difference, degrees) of every aligned frame pair on the path."""
    rows, cols = np.array([p[0] for p in path]), np.array([p[1] for p in path])
    a, b = reference[rows], submission[cols]
    both = ~np.isnan(a) & ~np.isnan(b)
    weighted = both * weights
    numerator = (np.abs(np.nan_to_num(a) - np.nan_to_num(b)) * weighted).sum(axis=1)
    denominator = weighted.sum(axis=1)
    return np.where(denominator > 0, numerator / np.maximum(denominator, 1e-12), pose2d.NO_OVERLAP_PENALTY)


def _compare_joints(reference_row: np.ndarray, submission_row: np.ndarray, weights: np.ndarray) -> list[dict[str, Any]]:
    """The angles that differ the most between two frames, biggest weighted difference first."""
    both = ~np.isnan(reference_row) & ~np.isnan(submission_row)
    difference = np.abs(np.nan_to_num(reference_row) - np.nan_to_num(submission_row))
    contribution = difference * weights * both
    total = float(contribution.sum())
    joints: list[dict[str, Any]] = []
    for column in np.argsort(-contribution):
        if len(joints) >= TOP_JOINTS or contribution[column] <= 0:
            break
        if difference[column] < MIN_JOINT_DIFFERENCE and joints:
            break
        code = pose2d.FEATURE_NAMES[int(column)]
        joints.append({
            "code": code,
            "label": JOINTS[code][0],
            "teacher_deg": round(float(reference_row[column]), 1),
            "student_deg": round(float(submission_row[column]), 1),
            "difference_deg": round(float(difference[column]), 1),
            "share_percent": round(100.0 * float(contribution[column]) / total, 1) if total > 0 else 0.0,
        })
    return joints


def _reason(joints: list[dict[str, Any]], teacher_time: float, student_time: float) -> str:
    if not joints:
        return "Động tác ở đoạn này khớp với giáo viên."
    parts = [
        f"{j['label']}: giáo viên {j['teacher_deg']:.0f}°, học viên {j['student_deg']:.0f}° (lệch {j['difference_deg']:.0f}°)"
        for j in joints
    ]
    return f"Lệch nhiều nhất khi học viên ở giây {student_time:.1f} so với giáo viên ở giây {teacher_time:.1f}: " + "; ".join(parts) + "."


def analyse(
    reference: np.ndarray,
    submission: np.ndarray,
    path: list[tuple[int, int]],
    weights: np.ndarray,
    score: float,
    reference_time: np.ndarray,
    submission_time: np.ndarray,
) -> tuple[dict[str, Any], list[tuple[int, int]]]:
    """Per-segment deductions.  ``*_time`` are the video seconds of every row of the cleaned sequences.

    Returns the report (without pictures) and, per segment, the worst (reference_row, submission_row) pair.
    """
    costs = step_costs(reference, submission, path, weights)
    columns = np.array([p[1] for p in path])
    segment_of = np.minimum((columns * SEGMENTS) // len(submission), SEGMENTS - 1)
    total_cost = float(costs.sum())
    lost = max(0.0, 100.0 - score)

    segments: list[dict[str, Any]] = []
    worst_pairs: list[tuple[int, int]] = []
    for segment in range(SEGMENTS):
        steps = np.flatnonzero(segment_of == segment)
        if steps.size == 0:
            continue
        rows, cols = [path[k][0] for k in steps], [path[k][1] for k in steps]
        worst = int(steps[np.argmax(costs[steps])])
        i, j = path[worst]
        share = float(costs[steps].sum()) / total_cost if total_cost > 1e-9 else 0.0
        joints = _compare_joints(reference[i], submission[j], weights) if total_cost > 1e-9 else []
        teacher_time, student_time = float(reference_time[i]), float(submission_time[j])
        segments.append({
            "index": len(segments) + 1,
            "student_start_s": round(float(submission_time[min(cols)]), 2),
            "student_end_s": round(float(submission_time[max(cols)]), 2),
            "teacher_start_s": round(float(reference_time[min(rows)]), 2),
            "teacher_end_s": round(float(reference_time[max(rows)]), 2),
            "mean_difference_deg": round(float(costs[steps].mean()), 2),
            "deduction": round(lost * share, 2),
            "share_percent": round(100.0 * share, 1),
            "worst_teacher_time_s": round(teacher_time, 2),
            "worst_student_time_s": round(student_time, 2),
            "worst_difference_deg": round(float(costs[worst]), 2),
            "joints": joints,
            "reason": _reason(joints, teacher_time, student_time),
            "image": None,
        })
        worst_pairs.append((i, j))

    spread = weights / weights.sum()
    deciding = [
        {"label": JOINTS[pose2d.FEATURE_NAMES[int(c)]][0], "share_percent": round(100.0 * float(spread[c]), 1)}
        for c in np.argsort(-spread)[:5]
    ]
    return {"segments": segments, "deciding_joints": deciding}, worst_pairs


# --------------------------------------------------------------------------- pictures
_BONE_COLORS = {  # BGR, close to the usual pose-estimation colours
    "head": (90, 220, 90),
    "arm": (255, 150, 40),
    "torso": (210, 80, 235),
    "leg": (40, 160, 255),
}
_BONES = (
    [("arm", b) for b in ((11, 13), (13, 15), (12, 14), (14, 16))]
    + [("torso", b) for b in ((11, 12), (11, 23), (12, 24), (23, 24))]
    + [("leg", b) for b in ((23, 25), (25, 27), (24, 26), (26, 28))]
)
_RED = (0, 0, 235)


def _read_frame(video: Path, frame_index: int, capture=None):
    import cv2

    owns_capture = capture is None
    if owns_capture:
        capture = cv2.VideoCapture(str(video))
    try:
        capture.set(cv2.CAP_PROP_POS_FRAMES, frame_index)
        ok, frame = capture.read()
    finally:
        if owns_capture:
            capture.release()
    return frame if ok else None


def _content_box(frame) -> tuple[int, int, int, int]:
    """The part of the frame that is not black borders (phone videos are often letter/pillar-boxed)."""
    bright = frame.max(axis=2) > 24
    columns, rows = np.flatnonzero(bright.mean(axis=0) > 0.02), np.flatnonzero(bright.mean(axis=1) > 0.02)
    if columns.size == 0 or rows.size == 0:
        return 0, 0, frame.shape[1], frame.shape[0]
    return int(columns[0]), int(rows[0]), int(columns[-1]) + 1, int(rows[-1]) + 1


def _find_person(landmarker, frame) -> list[tuple[float, float, float]] | None:
    """Pose landmarks as (x, y, visibility) in frame pixels.

    A small person in a big frame is missed by the detector, so after the whole picture a few
    full-width strips of it are tried, each enlarged.
    """
    import cv2
    import mediapipe as mp

    x0, y0, x1, y1 = _content_box(frame)
    strip = int((y1 - y0) * 0.6)
    windows = [(x0, y0, x1, y1)] + [(x0, top, x1, min(y1, top + strip)) for top in (y0, y0 + int(strip / 3), y1 - strip)]
    for left, top, right, bottom in windows:
        crop = frame[top:bottom, left:right]
        if crop.size == 0:
            continue
        zoom = DETECT_SIDE / max(crop.shape[:2])
        probe = cv2.resize(crop, (max(1, round(crop.shape[1] * zoom)), max(1, round(crop.shape[0] * zoom))), interpolation=cv2.INTER_AREA if zoom < 1 else cv2.INTER_CUBIC)
        rgb = np.ascontiguousarray(cv2.cvtColor(probe, cv2.COLOR_BGR2RGB))
        found = landmarker.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)).pose_landmarks
        if found:
            return [(left + p.x * crop.shape[1], top + p.y * crop.shape[0], p.visibility) for p in found[0]]
    return None


def _person_crop(points, width: int, height: int) -> tuple[int, int, int, int]:
    """Pixel box (x0, y0, x1, y1) around the detected person with some margin."""
    seen = [(x, y) for x, y, visibility in points if visibility >= MIN_DRAW_VISIBILITY]
    xs, ys = zip(*(seen or [(x, y) for x, y, _ in points]))
    pad_x, pad_y = 0.3 * (max(xs) - min(xs)) + 0.04 * width, 0.12 * (max(ys) - min(ys)) + 0.04 * height
    x0, x1 = max(0, int(min(xs) - pad_x)), min(width, int(max(xs) + pad_x))
    y0, y1 = max(0, int(min(ys) - pad_y)), min(height, int(max(ys) + pad_y))
    return (x0, y0, x1, y1) if x1 - x0 >= 32 and y1 - y0 >= 32 else (0, 0, width, height)


def _draw_panel(landmarker, frame, bad_bones: set[tuple[int, int]], caption: str):
    """One panel: the person cropped out of the frame, its stick figure (offending bones in red) and a caption bar."""
    import cv2

    height, width = frame.shape[:2]
    found = _find_person(landmarker, frame)
    x0, y0, x1, y1 = _person_crop(found, width, height) if found else _content_box(frame)
    scale = PANEL_HEIGHT / (y1 - y0)
    image = cv2.resize(frame[y0:y1, x0:x1], (max(1, round((x1 - x0) * scale)), PANEL_HEIGHT), interpolation=cv2.INTER_AREA)
    h, w = image.shape[:2]
    if found:
        points = [(int((x - x0) * scale), int((y - y0) * scale), visibility) for x, y, visibility in found]

        def usable(a: int, b: int) -> bool:
            return points[a][2] >= MIN_DRAW_VISIBILITY and points[b][2] >= MIN_DRAW_VISIBILITY

        for kind, (a, b) in _BONES:
            if usable(a, b):
                bad = (a, b) in bad_bones or (b, a) in bad_bones
                cv2.line(image, points[a][:2], points[b][:2], _RED if bad else _BONE_COLORS[kind], 6 if bad else 3, cv2.LINE_AA)
        for a, b in ((0, 2), (2, 7), (0, 5), (5, 8)):  # face
            if usable(a, b):
                cv2.line(image, points[a][:2], points[b][:2], _BONE_COLORS["head"], 2, cv2.LINE_AA)
        if usable(0, 11) and usable(0, 12):
            neck = ((points[11][0] + points[12][0]) // 2, (points[11][1] + points[12][1]) // 2)
            cv2.line(image, points[0][:2], neck, _BONE_COLORS["head"], 2, cv2.LINE_AA)
        for index in (0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28):
            if points[index][2] >= MIN_DRAW_VISIBILITY:
                cv2.circle(image, points[index][:2], 5, (255, 255, 255), -1, cv2.LINE_AA)
                cv2.circle(image, points[index][:2], 5, (40, 40, 40), 1, cv2.LINE_AA)
    else:
        cv2.putText(image, "no pose found", (10, h // 2), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 220, 255), 2, cv2.LINE_AA)
    header = np.zeros((HEADER_HEIGHT, w, 3), dtype=np.uint8)
    cv2.putText(header, caption, (8, 21), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2, cv2.LINE_AA)
    return np.vstack([header, image])


def _image_landmarker():
    from mediapipe.tasks.python import BaseOptions, vision

    options = vision.PoseLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=str(pose2d.model_path())),
        running_mode=vision.RunningMode.IMAGE,
        num_poses=1,
        min_pose_detection_confidence=0.3,
    )
    return vision.PoseLandmarker.create_from_options(options)


def render_comparison(
    reference_video: Path, reference_frame: int, reference_seconds: float,
    submission_video: Path, submission_frame: int, submission_seconds: float,
    bad_features: list[str], output: Path,
    *, landmarker=None, reference_capture=None, submission_capture=None,
) -> bool:
    """Write teacher | student side by side with stick figures; False when a frame cannot be read."""
    import cv2
    teacher = _read_frame(reference_video, reference_frame, reference_capture)
    student = _read_frame(submission_video, submission_frame, submission_capture)
    if teacher is None or student is None:
        return False
    bad_bones = {bone for code in bad_features for bone in JOINTS[code][1]}
    with ExitStack() as resources:
        if landmarker is None:
            landmarker = resources.enter_context(_image_landmarker())
        panels = [
            _draw_panel(landmarker, teacher, bad_bones, f"GV (mau) {reference_seconds:.1f}s"),
            _draw_panel(landmarker, student, bad_bones, f"HV {submission_seconds:.1f}s"),
        ]
    gap = np.full((panels[0].shape[0], 6, 3), 255, dtype=np.uint8)
    output.parent.mkdir(parents=True, exist_ok=True)
    return bool(cv2.imwrite(str(output), np.hstack([panels[0], gap, panels[1]]), [cv2.IMWRITE_JPEG_QUALITY, 85]))


# ------------------------------------------------------------------------------ entry
def attach(
    result: dict[str, Any],
    *,
    reference: np.ndarray, submission: np.ndarray,
    path: list[tuple[int, int]], weights: np.ndarray,
    reference_index: np.ndarray, submission_index: np.ndarray,
    reference_video: str, submission_video: str,
    reference_sampling: tuple[int, float], submission_sampling: tuple[int, float],
    report_dir: str | None,
) -> None:
    """Add ``result["report"]`` (and the pictures into ``report_dir``); a failure here never fails the grade."""
    if not report_dir:
        return
    try:
        ref_step, ref_fps = reference_sampling
        sub_step, sub_fps = submission_sampling
        ref_frames, sub_frames = reference_index * ref_step, submission_index * sub_step
        report, worst_pairs = analyse(
            reference, submission, path, weights, float(result["score"]), ref_frames / ref_fps, sub_frames / sub_fps
        )
        import cv2

        with ExitStack() as resources:
            landmarker = reference_capture = submission_capture = None
            for segment, (i, j) in zip(report["segments"], worst_pairs):
                name = f"seg-{segment['index']}.jpg"
                try:
                    if landmarker is None:
                        reference_capture = cv2.VideoCapture(reference_video)
                        resources.callback(reference_capture.release)
                        submission_capture = cv2.VideoCapture(submission_video)
                        resources.callback(submission_capture.release)
                        landmarker = resources.enter_context(_image_landmarker())
                    drawn = render_comparison(
                        Path(reference_video), int(ref_frames[i]), segment["worst_teacher_time_s"],
                        Path(submission_video), int(sub_frames[j]), segment["worst_student_time_s"],
                        [joint["code"] for joint in segment["joints"]], Path(report_dir) / name,
                        landmarker=landmarker, reference_capture=reference_capture,
                        submission_capture=submission_capture,
                    )
                except Exception as error:  # a picture is optional; keep the numbers
                    drawn = False
                    segment["image_error"] = f"{type(error).__name__}: {error}"[:200]
                    resources.close()
                    landmarker = reference_capture = submission_capture = None
                segment["image"] = name if drawn else None
        report.update({
            "version": REPORT_VERSION,
            "engine": result.get("engine"),
            "score": result["score"],
            "raw_distance": result["raw_distance"],
            "score_scale_degrees": result.get("score_scale_degrees"),
            "total_deduction": round(max(0.0, 100.0 - float(result["score"])), 2),
            "skeleton_source": "mediapipe",
        })
        result["report"] = report
    except Exception as error:
        result["report_error"] = f"{type(error).__name__}: {error}"[:300]
