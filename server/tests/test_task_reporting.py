import contextlib
import csv
import io
import json
import tempfile
import unittest
from datetime import date
from pathlib import Path

from task_reporting.cli import SERVER_ROOT, main, server_path
from task_reporting.models import TaskValidationError, parse_date, validate_task
from task_reporting.reader import TaskReadError, read_tasks
from task_reporting.reporting import filter_tasks, sort_tasks, summarize, write_csv

AS_OF = date(2026, 11, 28)


def record(**changes):
    """Return a fresh synthetic task for each test."""
    return {"id": 1, "title": "Learn Python", "priority": "Medium",
            "completed": False, "deadline": "2026-11-27", **changes}


class TaskValidationTests(unittest.TestCase):
    def test_normalization_and_large_ids(self):
        task = validate_task(record(id=9007199254740993, title="  नमस्ते Python  "))
        self.assertEqual(task.id, "9007199254740993")
        self.assertEqual(task.title, "नमस्ते Python")
        self.assertEqual(task.deadline, date(2026, 11, 27))

    def test_missing_deadline_and_extra_fields(self):
        data = record(details={"notes": "An extra field is ignored, never changed."})
        del data["deadline"]
        self.assertIsNone(validate_task(data).deadline)
        self.assertIn("details", data)

    def test_invalid_records(self):
        invalid = [None, [], record(id=True), record(id=" "), record(id=1.5),
                   record(title=""), record(title=5), record(priority="urgent"),
                   record(completed="false"), record(completed=0),
                   record(deadline="2026-02-30"), record(deadline="20261128"),
                   record(deadline=""), record(deadline=42)]
        for item in invalid:
            with self.subTest(item=item), self.assertRaises(TaskValidationError):
                validate_task(item)

    def test_strict_dates(self):
        self.assertEqual(parse_date("2024-02-29"), date(2024, 2, 29))
        for value in ("2026-02-29", "2026-11-28T00:00:00", "20261128"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                parse_date(value)

    def test_overdue_boundaries(self):
        self.assertTrue(validate_task(record()).is_overdue(AS_OF))
        for changes in ({"deadline": "2026-11-28"}, {"deadline": None},
                        {"completed": True}, {"deadline": "2026-11-29"}):
            self.assertFalse(validate_task(record(**changes)).is_overdue(AS_OF))


class FileAndReportTests(unittest.TestCase):
    def setUp(self):
        # Even temporary test files remain inside the approved server directory.
        self.temporary = tempfile.TemporaryDirectory(prefix="report-test-", dir=SERVER_ROOT)
        self.addCleanup(self.temporary.cleanup)
        self.folder = Path(self.temporary.name)
        self.input = self.folder / "tasks.json"
        self.output = self.folder / "report.csv"

    def save_input(self, value):
        self.input.write_text(json.dumps(value, ensure_ascii=False), encoding="utf-8")

    def test_read_bom_and_empty_list(self):
        self.input.write_text("\ufeff[]", encoding="utf-8")
        self.assertEqual(read_tasks(self.input), [])

    def test_read_failures_and_record_position(self):
        with self.assertRaises(TaskReadError):
            read_tasks(self.input)
        self.input.write_bytes(b"\xff")
        with self.assertRaises(TaskReadError):
            read_tasks(self.input)
        self.input.write_text("{", encoding="utf-8")
        with self.assertRaisesRegex(TaskReadError, "line 1"):
            read_tasks(self.input)
        self.save_input({"tasks": []})
        with self.assertRaisesRegex(TaskReadError, "array"):
            read_tasks(self.input)
        self.save_input([record(), record(id=2, completed="yes")])
        with self.assertRaisesRegex(TaskReadError, "record 2"):
            read_tasks(self.input)

    def test_duplicate_ids_include_numeric_string_collision(self):
        self.save_input([record(id=1), record(id="1")])
        with self.assertRaisesRegex(TaskReadError, "duplicate"):
            read_tasks(self.input)

    def test_counts_and_combined_filters(self):
        tasks = [validate_task(record()), validate_task(record(id=2, completed=True)),
                 validate_task(record(id=3, priority="High", deadline=None))]
        self.assertEqual(summarize(tasks, AS_OF), {"total": 3, "completed": 1, "pending": 2, "overdue": 1})
        self.assertEqual([task.id for task in filter_tasks(tasks, AS_OF, "overdue")], ["1"])
        self.assertEqual([task.id for task in filter_tasks(tasks, AS_OF, "pending", "High")], ["3"])
        self.assertEqual(len(filter_tasks(tasks, AS_OF, "completed")), 1)
        self.assertEqual(summarize([], AS_OF), {"total": 0, "completed": 0, "pending": 0, "overdue": 0})
        for keyword in ({"status": "bad"}, {"priority": "bad"}):
            with self.assertRaises(ValueError):
                filter_tasks(tasks, AS_OF, **keyword)

    def test_all_sort_modes_leave_original_unchanged(self):
        tasks = [validate_task(record(id="z", title="zebra", priority="Low", deadline=None)),
                 validate_task(record(id="a", title="apple", priority="High")),
                 validate_task(record(id="b", title="Banana", deadline="2026-11-26"))]
        self.assertEqual([t.id for t in sort_tasks(tasks)], ["b", "a", "z"])
        self.assertEqual([t.id for t in sort_tasks(tasks, "priority")], ["a", "b", "z"])
        self.assertEqual([t.id for t in sort_tasks(tasks, "title")], ["a", "b", "z"])
        self.assertEqual([t.id for t in tasks], ["z", "a", "b"])
        with self.assertRaises(ValueError):
            sort_tasks(tasks, "bad")

    def test_csv_unicode_quotes_newlines_and_formula_protection(self):
        title = 'नमस्ते, "Python"\nnext line'
        tasks = [validate_task(record(title=title)), validate_task(record(id="=1+1", title=" @SUM(1,2)"))]
        write_csv(tasks, self.output, AS_OF)
        with self.output.open(encoding="utf-8", newline="") as source:
            rows = list(csv.DictReader(source))
        self.assertEqual(rows[0]["title"], title)
        self.assertEqual(rows[0]["overdue"], "true")
        self.assertEqual(rows[0]["as_of"], "2026-11-28")
        self.assertEqual(rows[1]["id"], "'=1+1")
        self.assertTrue(rows[1]["title"].startswith("'"))

    def test_csv_never_overwrites_existing_file(self):
        self.output.write_text("keep this", encoding="utf-8")
        with self.assertRaises(FileExistsError):
            write_csv([], self.output, AS_OF)
        self.assertEqual(self.output.read_text(encoding="utf-8"), "keep this")

    def test_cli_end_to_end_and_safe_retry(self):
        self.save_input([record(), record(id=2, completed=True)])
        before = self.input.read_bytes()
        args = ["--input", str(self.input), "--output", str(self.output),
                "--as-of", "2026-11-28", "--status", "pending", "--sort", "priority"]
        stdout, stderr = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            self.assertEqual(main(args), 0)
            saved = self.output.read_bytes()
            self.assertEqual(main(args), 1)
        self.assertIn("total=1, completed=0, pending=1, overdue=1", stdout.getvalue())
        self.assertIn("nothing was overwritten", stderr.getvalue())
        self.assertEqual(self.output.read_bytes(), saved)
        self.assertEqual(self.input.read_bytes(), before)

    def test_cli_rejects_bad_records_without_creating_report(self):
        self.save_input([record(completed="false")])
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(main(["--input", str(self.input), "--output", str(self.output)]), 1)
        self.assertFalse(self.output.exists())

    def test_cli_reports_output_errors(self):
        self.save_input([])
        blocker = self.folder / "not-a-directory"
        blocker.write_text("keep", encoding="utf-8")
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(main(["--input", str(self.input), "--output", str(blocker / "report.csv")]), 1)
        self.assertEqual(blocker.read_text(encoding="utf-8"), "keep")

    def test_paths_stay_under_server(self):
        self.assertEqual(server_path("data/sample_tasks.json"), SERVER_ROOT / "data/sample_tasks.json")
        with self.assertRaises(ValueError):
            server_path("../outside.json")
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(main(["--output", "../outside.csv"]), 1)

    def test_sample_counts_are_reproducible(self):
        tasks = read_tasks(SERVER_ROOT / "data/sample_tasks.json")
        self.assertEqual(summarize(tasks, AS_OF), {"total": 6, "completed": 2, "pending": 4, "overdue": 1})


if __name__ == "__main__":
    unittest.main()
