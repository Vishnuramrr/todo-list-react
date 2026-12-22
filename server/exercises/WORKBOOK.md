# Week 1 — learn by working with your task-reporting tool

Everything here uses the synthetic tasks in `server/data/sample_tasks.json`.
No database, secrets, environment files, browser storage or extra packages are
needed. Only edit `server/exercises/practice.py` for the six exercises. The working
reporting tool is kept separate. Answers are in `solutions.py`; try first, then
compare. This workbook is practice material, not a claim that you have completed it.

## Start here (PowerShell)

```powershell
cd D:\Todo\todo-list-react\server
python --version
python -m exercises.check --help
```

Python 3.10+ is required. If you created the virtual environment in the main
README, use `.\.venv\Scripts\python.exe` in place of `python` below. Do not paste
Python statements directly into PowerShell: run `python` first for an interactive
Python prompt (`>>>`); use `exit()` to return to PowerShell.

## Warm-up — variables, types and operators (10 minutes)

At the Python prompt:

```python
from pathlib import Path
from task_reporting.reader import read_tasks
tasks = read_tasks(Path("data/sample_tasks.json"))
first = tasks[0]
print(first.title)
print(type(first.completed))
print(len(tasks))
completed = 2
total = 6
print(completed / total * 100)
```

Predict before running: is `first.completed` a string or a boolean? What does
`tasks[0]` mean? Compare `/` (division), `//` (floor division), `%` (remainder),
`==` (comparison), and `=` (assignment). A Python variable holds a reference to
an object. The Task object is frozen; do not try to change its fields.

## 1. Count completed tasks — conditions and loops (15 minutes)

Implement `count_completed(tasks)` in `practice.py`:

1. Start a counter at zero.
2. Visit each task using `for`.
3. If `task.completed` is true, increase the counter.
4. Return the counter **after** the loop.

```powershell
python -m exercises.check 1
```

Expected: **2** for the sample and **0** for an empty list. A `return` inside the
loop exits early; a missing `return` produces `None`. Indentation is meaningful.

## 2. Select pending titles — lists (15 minutes)

Implement `pending_titles(tasks)`. Create a list, append `task.title` when
`not task.completed`, and return the list. Keep input order. Do not print instead
of returning; the check needs the result as a value.

```powershell
python -m exercises.check 2
```

Expect four titles, starting with `Read about dictionaries`. Empty input gives
`[]`. After it passes, try rewriting the loop as a list comprehension.

## 3. Group priorities — dictionaries (15 minutes)

Implement `priority_counts(tasks)` with a dictionary initialized to
`{"High": 0, "Medium": 0, "Low": 0}`. For each task, increase the matching value.

```powershell
python -m exercises.check 3
```

Expect two per priority. Empty input must still contain all three keys, each zero.
`counts[task.priority]` looks up a dictionary value using a dynamic key.

## 4. Unique priorities — sets and tuples (15 minutes)

Implement `priority_overview(tasks)`:

- Collect priorities into a set using `.add()` (duplicates disappear).
- Sort the set alphabetically and convert the resulting list to a tuple.
- Return a two-item tuple: `(priorities, sorted_priorities)`.

```powershell
python -m exercises.check 4
```

Expected: `({"High", "Medium", "Low"}, ("High", "Low", "Medium"))`.
Set display order may differ; that is fine. Alphabetical order differs from
urgency order. `{}` is an empty dictionary; `set()` is an empty set. Tuple slots
cannot be reassigned, but a mutable set stored inside a tuple can still change.

## 5. Completion percentage — functions and basic OOP (20 minutes)

Finish `TaskOverview.completion_percent()` using `self.tasks` and your completed
counter. Return `0.0` when there are no tasks; otherwise calculate
`completed / total * 100` and round to one decimal with `round(value, 1)`.

```powershell
python -m exercises.check 5
```

Expected sample: **33.3**, not **0.333**. `__init__` stores the tasks on each
instance; `self` refers to that particular instance. Make two TaskOverview
instances and observe that they can describe different lists.

## 6. Read safely — JSON, files and exceptions (20 minutes)

Import `read_tasks` and `TaskReadError` from `task_reporting.reader` in
`practice.py`. Implement `load_task_count(path)`:

1. Inside `try`, load tasks with `read_tasks(path)`.
2. Catch `TaskReadError` and return `None`.
3. On success, return the task count.

```powershell
python -m exercises.check 6
```

The sample gives **6**, a missing/invalid file gives **None**, and a valid empty
array gives **0**. Why is None different from zero? Inspect `reader.py` to see
`with path.open(...)`, `json.load()`, and `raise ... from error`. The runner creates
and cleans only synthetic temporary files inside `server/`.

## 7. CSV mini-lab — reuse the existing tool (15 minutes)

Predict the counts, then run this in PowerShell (not at the Python prompt):

```powershell
python -m task_reporting.cli --as-of 2026-11-28 --status pending --sort priority --output reports/exercise-pending.csv
```

Expected: total 4, completed 0, pending 4, overdue 1. Open the CSV. Explain why
`Write a filtering function` is not overdue on 28 November, why completed tasks
are absent, and why High sorts before Medium.

Repeat with `--status overdue` and a **new** output name. Rerun the same filename
to see safe overwrite protection. Read `write_csv()` and identify the header,
row loop, `with` context manager and exclusive `"x"` file mode. Keep the source
sample unchanged.

## Check progress and compare answers

```powershell
python -m exercises.check
python -m exercises.check 1 --solutions
python -m exercises.check --solutions
python -m unittest discover -s tests -v
```

The practice runner intentionally reports `NotImplementedError` until you replace
the TODOs. A failing assertion shows actual versus expected results. Start with
one exercise. Reference checks must pass; the existing regression suite verifies
the tool/reference harness independently of unfinished learner exercises.

After comparing an answer, close `solutions.py` and write it again from memory.
Then explain each line aloud. Do not hardcode the sample's counts: empty inputs
and other inputs are checked too.

## Git learning — read-only (optional)

From `server/`, `git status --short -- .` and `git diff -- .` help inspect this
directory without staging, committing or pushing. Git diff does not show the
contents of untracked files; inspect those in your editor. These commands do not
upload data. Do not add exports containing private data to Git.

## Send back your first result

Start with exercise 1. Share only your function and its check output if you want
feedback. You never need to share credentials or personal task exports.
