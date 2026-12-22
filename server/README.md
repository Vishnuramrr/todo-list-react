# MySpace — Week 1 Python task reporting

For hands-on practice, open [exercises/WORKBOOK.md](exercises/WORKBOOK.md).
Edit `exercises/practice.py`, then run `python -m exercises.check 1`.
Reference solutions are separate from your practice and the working tool.

This is a learning tool inside the existing MySpace repository, not a replacement
application. It uses Python's standard library only. It makes no network requests,
does not load environment files, and never accesses Supabase or the running app's
storage. The bundled JSON is entirely synthetic.

## Requirements and virtual environment

Use Python 3.10 or newer. In PowerShell:

```powershell
Set-Location D:\Todo\todo-list-react\server
python --version
python -m venv .venv
.\.venv\Scripts\python.exe -m task_reporting.cli --help
```

No package installation is needed. Using the virtual environment's interpreter
directly avoids PowerShell activation-policy issues. Optional activation:
`.\.venv\Scripts\Activate.ps1`; use `deactivate` when finished. The virtual
environment is local and ignored by `server/.gitignore`; do not commit it.

## Run a report

From `server/`, either use `python` or the virtual environment interpreter:

```powershell
python -m task_reporting.cli --as-of 2026-11-28
python -m task_reporting.cli --as-of 2026-11-28 --status overdue --output reports/overdue.csv
python -m task_reporting.cli --as-of 2026-11-28 --status pending --priority High --sort priority --output reports/high-priority.csv
python -m task_reporting.cli --sort title --output reports/by-title.csv
```

The first command produces `reports/tasks.csv` and prints:

```text
Selected tasks: total=6, completed=2, pending=4, overdue=1
```

Without `--as-of`, the reporting date is today's local date. All counts describe
the **selected** tasks after filtering; overdue is a subset of pending. A task due
on the reporting date is not overdue. An already completed task is never overdue.
This tool measures current records, not historical completion trends.

Sort choices: `deadline` (earliest first, undated last), `priority` (High, Medium,
Low), `title` (case-insensitive). Ties use title/ID for predictable ordering.

Input/output paths are relative to `server/`, or absolute paths within it. Paths
resolving outside `server/` are rejected. Existing output files are never replaced;
choose a new filename on a repeated run. Input JSON is never modified. Low-level
reporting helpers accept Paths; the directory boundary is enforced by the CLI.
An interrupted or failed disk write may leave a partial *new* output file; retry
with a new filename after resolving the storage issue.

CSV contains `id,title,priority,completed,deadline,overdue,as_of`. Text that could
be interpreted as a spreadsheet formula is prefixed with an apostrophe in the CSV;
the source and in-memory task are unchanged. Unicode, commas, quotes and newlines
are supported through `csv.DictWriter`.

## Input format and validation

The root must be a JSON array, including `[]` for no tasks. Each object requires:

```json
{"id": "practice-1", "title": "Study Python", "priority": "High", "completed": false, "deadline": "2026-11-28"}
```

- `id`: nonblank string or integer; integer IDs become strings without float conversion.
- `title`: nonblank string; surrounding whitespace is removed.
- `priority`: exactly `High`, `Medium` or `Low`.
- `completed`: JSON `true` or `false`, not `"false"`, `0` or `1`.
- `deadline`: valid `YYYY-MM-DD`, `null`, or omitted. Empty strings are invalid.
- Additional fields are ignored by this report; the original JSON stays intact.

Duplicate normalized IDs (including `1` and `"1"`) are rejected. Any invalid record
stops the report with its record number; records are never silently dropped. UTF-8
JSON with or without a BOM is accepted. Wrapped exports such as `{"tasks": [...]}`
are not accepted directly. For this phase, prefer the synthetic sample; if using a
copied export later, place only the task array inside `server/data/` and keep it
private. Never use credential files as input.

Failures print a helpful message to stderr and return exit code 1; command-line
usage errors return 2; successful runs return 0.

## Run tests

```powershell
Set-Location D:\Todo\todo-list-react\server
python -m unittest discover -s tests -v
```

Tests use synthetic records and temporary directories inside `server/`. Temporary
files are cleaned after each test. No live data, network access or frontend startup
is needed. Tests cover invalid JSON/records, duplicate IDs, date boundaries,
filters, sorting, counts, CSV quoting/Unicode/formula safety, CLI errors, directory
boundaries, input preservation and refusing output overwrites.

## Learn the modules

| Module | Concepts and a practice exercise |
|---|---|
| `task_reporting/__init__.py` | Packages: marks a directory of related Python modules. |
| `models.py` | Variables, type hints, strings, booleans, conditions, tuples, dataclasses, methods and custom exceptions. Follow `Task.is_overdue()` with different dates. `frozen=True` prevents changing a Task's fields after construction. |
| `reader.py` | File context managers (`with` closes files), JSON-to-list/dictionary conversion, loops, `enumerate`, a set for duplicate detection, and `try/except`. Try a malformed record and read the error. |
| `reporting.py` | Functions, lists, dictionary lookups, tuple sort keys, lambdas, generators, `sum`, and CSV output. Compare all three sort orders. `sorted()` creates a new list instead of rearranging the input. |
| `cli.py` | Imports, optional arguments, `argparse`, `pathlib`, formatted strings, return codes and the `__main__` entry point. Run `--help`, then combine filters. |
| `tests/test_task_reporting.py` | Basic OOP through `unittest.TestCase`, assertions, setup/cleanup, subtests and temporary files. Add a test for another deadline boundary. |

Type hints explain intended types; explicit validation still checks external JSON
at runtime. `TaskValidationError` and `TaskReadError` are classes inheriting from
`ValueError`. `raise ... from error` preserves the underlying cause for debugging.
Python `None` corresponds to JSON `null`; Python booleans are `True`/`False` whereas
JSON uses `true`/`false`.

Start by reading models → reader → reporting → cli, then run the tests. This phase
adds no FastAPI, database drivers, AI features, deployment or changes to React.
