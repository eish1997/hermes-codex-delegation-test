# Codex Runs Dashboard

Codex Runs Dashboard is a static local HTML tool for viewing a Markdown task index.

## Open

Double-click `dashboard/index.html` to open it in a browser.

The page tries to load `sample-index.md` from the same directory. If the browser blocks local file reads for a double-clicked page, it falls back to the embedded copy of the sample data so the dashboard still opens without a local server.

Use **Choose INDEX.md** to load a real Hermes task index from disk. The selected file stays local in the browser and is not uploaded anywhere.

## Data Format

Keep `sample-index.md` as a Markdown table with these columns:

| Task ID | Status | Repo | Worktree | Branch | Commit | PR | Next Step |
| --- | --- | --- | --- | --- | --- | --- | --- |

Supported status filters are `all`, `blocked`, `needs-review`, `pr-created`, and `done`.
