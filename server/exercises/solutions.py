"""Reference answers. Try practice.py before opening this file."""

from pathlib import Path

from task_reporting.models import Task
from task_reporting.reader import TaskReadError, read_tasks


def count_completed(tasks: list[Task]) -> int:
    count = 0
    for task in tasks:
        if task.completed:
            count += 1
    return count


def pending_titles(tasks: list[Task]) -> list[str]:
    titles = []
    for task in tasks:
        if not task.completed:
            titles.append(task.title)
    return titles


def priority_counts(tasks: list[Task]) -> dict[str, int]:
    counts = {"High": 0, "Medium": 0, "Low": 0}
    for task in tasks:
        counts[task.priority] += 1
    return counts


def priority_overview(tasks: list[Task]) -> tuple[set[str], tuple[str, ...]]:
    priorities = set()
    for task in tasks:
        priorities.add(task.priority)
    return priorities, tuple(sorted(priorities))


class TaskOverview:
    def __init__(self, tasks: list[Task]):
        self.tasks = tasks

    def completion_percent(self) -> float:
        if not self.tasks:
            return 0.0
        completed = count_completed(self.tasks)
        return round(completed / len(self.tasks) * 100, 1)


def load_task_count(path: Path) -> int | None:
    try:
        tasks = read_tasks(path)
    except TaskReadError:
        return None
    return len(tasks)
