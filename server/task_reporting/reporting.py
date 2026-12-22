"""Pure filtering/counting functions and safe, explicit CSV creation."""

import csv
import io
from datetime import date
from pathlib import Path

from .models import Task

PRIORITY_ORDER = {"High": 0, "Medium": 1, "Low": 2}
CSV_FIELDS = ("id", "title", "priority", "completed", "deadline", "overdue", "as_of")


def filter_tasks(tasks: list[Task], as_of: date, status: str = "all",
                 priority: str | None = None) -> list[Task]:
    if status not in ("all", "completed", "pending", "overdue"):
        raise ValueError("Unknown status filter.")
    if priority is not None and priority not in PRIORITY_ORDER:
        raise ValueError("Unknown priority filter.")
    result = []
    for task in tasks:
        matches_status = (status == "all"
                          or status == "completed" and task.completed
                          or status == "pending" and not task.completed
                          or status == "overdue" and task.is_overdue(as_of))
        if matches_status and (priority is None or task.priority == priority):
            result.append(task)
    return result


def sort_tasks(tasks: list[Task], by: str = "deadline") -> list[Task]:
    # Tuple keys provide deterministic tie-breakers. Missing deadlines sort last.
    keys = {
        "deadline": lambda task: (task.deadline or date.max, task.title.casefold(), task.id),
        "priority": lambda task: (PRIORITY_ORDER[task.priority], task.title.casefold(), task.id),
        "title": lambda task: (task.title.casefold(), task.id),
    }
    if by not in keys:
        raise ValueError("Unknown sort field.")
    return sorted(tasks, key=keys[by])


def summarize(tasks: list[Task], as_of: date) -> dict[str, int]:
    completed = sum(task.completed for task in tasks)
    return {"total": len(tasks), "completed": completed,
            "pending": len(tasks) - completed,
            "overdue": sum(task.is_overdue(as_of) for task in tasks)}


def spreadsheet_safe(value: str) -> str:
    """Prevent task text from being interpreted as a spreadsheet formula."""
    stripped = value.lstrip()
    if value.startswith(("\t", "\r", "\n")) or stripped.startswith(("=", "+", "-", "@")):
        return "'" + value
    return value


def write_csv(tasks: list[Task], path: Path, as_of: date) -> None:
    # Prepare the entire report before creating a file. 'x' never overwrites.
    buffer = io.StringIO(newline="")
    writer = csv.DictWriter(buffer, fieldnames=CSV_FIELDS)
    writer.writeheader()
    for task in tasks:
        writer.writerow({"id": spreadsheet_safe(task.id), "title": spreadsheet_safe(task.title),
                         "priority": task.priority, "completed": str(task.completed).lower(),
                         "deadline": task.deadline.isoformat() if task.deadline else "",
                         "overdue": str(task.is_overdue(as_of)).lower(), "as_of": as_of.isoformat()})
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("x", encoding="utf-8", newline="") as destination:
        destination.write(buffer.getvalue())
