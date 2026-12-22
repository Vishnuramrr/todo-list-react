"""Read UTF-8 JSON, validate every record and reject duplicate task IDs."""

import json
from pathlib import Path

from .models import Task, TaskValidationError, validate_task


class TaskReadError(ValueError):
    """The input file could not be read as a complete valid task list."""


def read_tasks(path: Path) -> list[Task]:
    try:
        # utf-8-sig also accepts UTF-8 exports with a byte-order mark.
        with path.open(encoding="utf-8-sig") as source:
            records = json.load(source)
    except json.JSONDecodeError as error:
        raise TaskReadError(f"Invalid JSON at line {error.lineno}, column {error.colno}.") from error
    except (OSError, UnicodeError) as error:
        raise TaskReadError("Cannot read the input file. Check its path, permissions and UTF-8 encoding.") from error
    if not isinstance(records, list):
        raise TaskReadError("The JSON root must be an array of task objects.")
    tasks = []
    seen_ids = set()
    for position, record in enumerate(records, start=1):
        try:
            task = validate_task(record)
        except TaskValidationError as error:
            raise TaskReadError(f"Task record {position}: {error}") from error
        if task.id in seen_ids:
            raise TaskReadError(f"Task record {position}: duplicate id.")
        seen_ids.add(task.id)
        tasks.append(task)
    return tasks
