"""Edit this file as you work through WORKBOOK.md. No live data is used."""

from pathlib import Path

from task_reporting.models import Task


def count_completed(tasks: list[Task]) -> int:
    """Exercise 1: use a counter, a loop and an if statement."""
    raise NotImplementedError("Exercise 1: count completed tasks")


def pending_titles(tasks: list[Task]) -> list[str]:
    """Exercise 2: return pending titles in their original order."""
    raise NotImplementedError("Exercise 2: build a list of pending titles")


def priority_counts(tasks: list[Task]) -> dict[str, int]:
    """Exercise 3: include High, Medium and Low, even when their count is zero."""
    raise NotImplementedError("Exercise 3: count each priority in a dictionary")


def priority_overview(tasks: list[Task]) -> tuple[set[str], tuple[str, ...]]:
    """Exercise 4: return (unique priorities, alphabetically sorted priorities)."""
    raise NotImplementedError("Exercise 4: practise sets and tuples")


class TaskOverview:
    """Exercise 5: store tasks in an instance and calculate completion percent."""

    def __init__(self, tasks: list[Task]):
        self.tasks = tasks

    def completion_percent(self) -> float:
        """Return 0.0 for no tasks, otherwise a percentage rounded to 1 decimal."""
        raise NotImplementedError("Exercise 5: calculate a percentage using self.tasks")


def load_task_count(path: Path) -> int | None:
    """Exercise 6: use read_tasks; return None on TaskReadError, else task count."""
    raise NotImplementedError("Exercise 6: handle file and JSON validation errors")
