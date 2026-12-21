"""Grading adapter: picks the engine that scores a (reference, student) video pair.

``GRADING_ENGINE`` (default ``pose2d``):

* ``pose2d`` - real score from MediaPipe pose estimation + DTW (see ``app/pose2d.py``).
* ``gvhmr``  - optional 3D engine: GVHMR in WSL2 on the GPU + the same angle/DTW scoring
  (see ``app/gvhmr_engine.py``; needs the licensed SMPL/checkpoint assets, slow).
* ``mock``   - fixed ``score 0`` result for pure integration tests (``is_mock: true``).
"""

import os
from pathlib import Path
from typing import Any

from app import gvhmr_engine, pose2d
from app.pose2d import GradingConfigurationError, PoseExtractionError  # noqa: F401  (re-exported)


def engine_name() -> str:
    return os.getenv("GRADING_ENGINE", "pose2d").strip().lower()


def grade_pair(reference_video_path: str, student_video_path: str, report_dir: str | None = None) -> dict[str, Any]:
    """``report_dir``: when given, the engine also writes its explanation (pictures) there and returns it as ``report``."""
    engine = engine_name()
    if engine == "mock":
        if not Path(reference_video_path).is_file() or not Path(student_video_path).is_file():
            raise FileNotFoundError("One or both videos are missing from local storage")
        return {"score": 0.0, "raw_distance": 0.0, "is_mock": True, "engine": "mock"}
    if engine == "pose2d":
        return pose2d.grade_pair(reference_video_path, student_video_path, report_dir)
    if engine == "gvhmr":
        return gvhmr_engine.grade_pair(reference_video_path, student_video_path, report_dir)
    raise GradingConfigurationError(f"Unknown GRADING_ENGINE '{engine}' (use 'pose2d', 'gvhmr' or 'mock')")


def engine_ready() -> bool:
    """True when the configured engine can grade right now (used by /health)."""
    engine = engine_name()
    return engine == "mock" or (engine == "pose2d" and pose2d.model_ready()) or (engine == "gvhmr" and gvhmr_engine.model_ready())
