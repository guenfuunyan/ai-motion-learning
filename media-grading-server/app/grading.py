"""Grading adapter boundary for a real pose-estimation model."""

from pathlib import Path


def grade_pair(reference_video_path: str, student_video_path: str, mock: bool = True) -> dict[str, float | bool]:
    """Return a score and raw distance, or fail clearly when real inference is not installed.

    Replace the real-mode branch with your pose estimation, temporal alignment,
    distance calculation, and rubric mapping. The mock result exists only to
    smoke-test API integration and must not be used as an actual grade.
    """
    if not Path(reference_video_path).is_file() or not Path(student_video_path).is_file():
        raise FileNotFoundError("One or both videos are missing from local storage")
    if not mock:
        raise NotImplementedError(
            "Real AI grading is not configured. Implement grade_pair() in app/grading.py "
            "or set MOCK_GRADING=true for integration-only mock results."
        )
    return {"score": 0.0, "raw_distance": 0.0}
