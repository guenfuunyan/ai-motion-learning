import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

from fastapi import BackgroundTasks
from app import main


class JobDedupTests(unittest.TestCase):
    def test_concurrent_pair_shares_active_job_and_restart_allows_retry(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            with patch.multiple(main, DATA_DIR=root, VIDEO_DIR=root / "videos",
                                REPORT_DIR=root / "reports", DATABASE_PATH=root / "jobs.sqlite3"):
                main.initialize_storage()
                with main.database() as connection:
                    for video_id in ("a", "b"):
                        filename = video_id + ".mp4"
                        (main.VIDEO_DIR / filename).write_bytes(b"test")
                        connection.execute("INSERT INTO videos VALUES (?, ?, ?)", (video_id, filename, main.utc_now()))
                request = main.CreateJobRequest(source_video_id_a="a", source_video_id_b="b")
                tasks = [BackgroundTasks(), BackgroundTasks()]
                with ThreadPoolExecutor(max_workers=2) as workers:
                    results = list(workers.map(lambda task: main.create_grading_job(request, task), tasks))
                self.assertEqual(results[0]["job_id"], results[1]["job_id"])
                self.assertEqual(sum(len(task.tasks) for task in tasks), 1)
                main.initialize_storage()
                self.assertEqual(main.get_job_status(results[0]["job_id"])["status"], "failed")
                retry = main.create_grading_job(request, BackgroundTasks())
                self.assertNotEqual(retry["job_id"], results[0]["job_id"])
