"""Task data types and validation; this module never reads or writes files."""

from dataclasses import dataclass
from datetime import date


class TaskValidationError(ValueError):
    """An input task does not match the reporting tool's expected format."""


def parse_date(value: str) -> date:
    """Accept exactly YYYY-MM-DD, not compact dates or timestamps."""
    if not isinstance(value, str):
        raise ValueError("Expected a date in YYYY-MM-DD format.")
    parsed = date.fromisoformat(value)
    if parsed.isoformat() != value:
        raise ValueError("Expected a date in YYYY-MM-DD format.")
    return parsed


@dataclass(frozen=True)
class Task:
    """A small immutable representation, independent of the React application."""

    id: str
    title: str
    priority: str
    completed: bool
    deadline: date | None

    def is_overdue(self, as_of: date) -> bool:
        return not self.completed and self.deadline is not None and self.deadline < as_of


def validate_task(record: object) -> Task:
    if not isinstance(record, dict):
        raise TaskValidationError("Each task must be a JSON object.")
    task_id = record.get("id")
    if isinstance(task_id, bool) or not isinstance(task_id, (str, int)):
        raise TaskValidationError("id must be a non-empty string or integer.")
    task_id = str(task_id).strip()
    if not task_id:
        raise TaskValidationError("id must not be blank.")
    title = record.get("title")
    if not isinstance(title, str) or not title.strip():
        raise TaskValidationError("title must be a non-empty string.")
    priority = record.get("priority")
    if priority not in ("High", "Medium", "Low"):
        raise TaskValidationError("priority must be High, Medium or Low.")
    completed = record.get("completed")
    if not isinstance(completed, bool):
        raise TaskValidationError("completed must be true or false, not text or a number.")
    raw_deadline = record.get("deadline")
    try:
        deadline = None if raw_deadline is None else parse_date(raw_deadline)
    except (ValueError, TypeError) as error:
        raise TaskValidationError("deadline must be null or a valid YYYY-MM-DD date.") from error
    return Task(task_id, title.strip(), priority, completed, deadline)
