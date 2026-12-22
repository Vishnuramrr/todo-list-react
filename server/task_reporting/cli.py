"""Run from server with: python -m task_reporting.cli --help."""

import argparse
import sys
from datetime import date
from pathlib import Path

from .models import parse_date
from .reader import TaskReadError, read_tasks
from .reporting import filter_tasks, sort_tasks, summarize, write_csv

SERVER_ROOT = Path(__file__).resolve().parents[1]


def server_path(value: str) -> Path:
    """Resolve relative paths under server and reject paths outside it."""
    path = Path(value)
    resolved = (path if path.is_absolute() else SERVER_ROOT / path).resolve()
    if not resolved.is_relative_to(SERVER_ROOT):
        raise ValueError("Input and output paths must stay inside the server directory.")
    return resolved


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Offline MySpace task reporting; no network or database access.")
    parser.add_argument("--input", default="data/sample_tasks.json", help="Task JSON path inside server")
    parser.add_argument("--output", default="reports/tasks.csv", help="New CSV path inside server; existing files are preserved")
    parser.add_argument("--as-of", type=parse_date, default=date.today(), help="Reporting date YYYY-MM-DD; default: today")
    parser.add_argument("--status", choices=("all", "completed", "pending", "overdue"), default="all")
    parser.add_argument("--priority", choices=("High", "Medium", "Low"))
    parser.add_argument("--sort", choices=("deadline", "priority", "title"), default="deadline")
    args = parser.parse_args(argv)
    try:
        source, output = server_path(args.input), server_path(args.output)
        tasks = read_tasks(source)
        selected = sort_tasks(filter_tasks(tasks, args.as_of, args.status, args.priority), args.sort)
        counts = summarize(selected, args.as_of)
        write_csv(selected, output, args.as_of)
    except FileExistsError:
        print("Error: Output already exists. Choose a new --output filename; nothing was overwritten.", file=sys.stderr)
        return 1
    except (TaskReadError, OSError, ValueError) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    print(f"Reporting date: {args.as_of.isoformat()}")
    print("Selected tasks: " + ", ".join(f"{key}={value}" for key, value in counts.items()))
    print(f"CSV created: {output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
