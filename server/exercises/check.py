"""Check one exercise without changing data or writing reports."""

import argparse
import importlib
import tempfile
import unittest
from pathlib import Path

from task_reporting.models import validate_task
from task_reporting.reader import read_tasks

ROOT = Path(__file__).resolve().parents[1]


def build_suite(answers, number: int | None = None) -> unittest.TestSuite:
    """Use the same checks for learner code and reference answers."""
    class ExerciseChecks(unittest.TestCase):
        def setUp(self):
            self.tasks = read_tasks(ROOT / "data/sample_tasks.json")

        def test_1_counter(self):
            self.assertEqual(answers.count_completed(self.tasks), 2)
            self.assertEqual(answers.count_completed([]), 0)
            self.assertEqual(answers.count_completed([self.tasks[0]]), 1)

        def test_2_pending_list(self):
            self.assertEqual(answers.pending_titles(self.tasks), [
                "Read about dictionaries", "Write a filtering function",
                "Review CSV output", "Plan the next learning session"])
            self.assertEqual(answers.pending_titles([]), [])
            self.assertEqual(answers.pending_titles([self.tasks[0]]), [])

        def test_3_dictionary(self):
            self.assertEqual(answers.priority_counts(self.tasks), {"High": 2, "Medium": 2, "Low": 2})
            self.assertEqual(answers.priority_counts([]), {"High": 0, "Medium": 0, "Low": 0})
            self.assertEqual(answers.priority_counts([self.tasks[0]]), {"High": 1, "Medium": 0, "Low": 0})

        def test_4_collections(self):
            actual = answers.priority_overview(self.tasks)
            self.assertIsInstance(actual, tuple)
            self.assertIsInstance(actual[0], set)
            self.assertIsInstance(actual[1], tuple)
            self.assertEqual(actual, ({"High", "Medium", "Low"}, ("High", "Low", "Medium")))
            self.assertEqual(answers.priority_overview([]), (set(), ()))

        def test_5_class(self):
            report = answers.TaskOverview(self.tasks)
            self.assertEqual(report.completion_percent(), 33.3)
            self.assertEqual(answers.TaskOverview([]).completion_percent(), 0.0)
            self.assertEqual(answers.TaskOverview([self.tasks[0]]).completion_percent(), 100.0)
            # An unrelated input prevents accidentally passing with fixed sample counts.
            extra = validate_task({"id": "extra", "title": "Extra", "priority": "High", "completed": False})
            self.assertEqual(answers.TaskOverview([self.tasks[0], extra]).completion_percent(), 50.0)

        def test_6_files_and_errors(self):
            self.assertEqual(answers.load_task_count(ROOT / "data/sample_tasks.json"), 6)
            with tempfile.TemporaryDirectory(prefix="exercise-", dir=ROOT) as folder:
                path = Path(folder) / "synthetic.json"
                self.assertIsNone(answers.load_task_count(path))
                path.write_text("not JSON", encoding="utf-8")
                self.assertIsNone(answers.load_task_count(path))
                path.write_text('[{"id": true}]', encoding="utf-8")
                self.assertIsNone(answers.load_task_count(path))
                path.write_text("[]", encoding="utf-8")
                self.assertEqual(answers.load_task_count(path), 0)

    names = unittest.defaultTestLoader.getTestCaseNames(ExerciseChecks)
    if number is not None:
        names = [name for name in names if name.startswith(f"test_{number}_")]
    return unittest.TestSuite(ExerciseChecks(name) for name in names)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Check your Week 1 answers; unfinished exercises are expected to fail.")
    parser.add_argument("number", type=int, choices=range(1, 7), nargs="?", help="Exercise 1–6; omit to check all")
    parser.add_argument("--solutions", action="store_true", help="Check reference answers instead of your work")
    args = parser.parse_args(argv)
    answers = importlib.import_module("exercises.solutions" if args.solutions else "exercises.practice")
    print("Checking reference answers." if args.solutions else "Checking practice.py. NotImplementedError means the exercise is still a TODO.", flush=True)
    result = unittest.TextTestRunner(verbosity=2).run(build_suite(answers, args.number))
    return 0 if result.wasSuccessful() else 1


if __name__ == "__main__":
    raise SystemExit(main())
