"""Storage-only mock grading adapter."""

from pathlib import Path


def grade_pair(reference_video_path: str, student_video_path: str) -> dict[str, float | bool]:
    """Return a fixed mock result without running any AI model."""
    if not Path(reference_video_path).is_file() or not Path(student_video_path).is_file():
        raise FileNotFoundError("One or both videos are missing from local storage")
    return {"score": 0.0, "raw_distance": 0.0, "is_mock": True}
