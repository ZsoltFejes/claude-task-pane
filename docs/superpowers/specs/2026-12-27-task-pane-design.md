# Task pane design

## Intent

Show the session's task list beside the chat at all times, so it is clear what
is running, what is done and what is left without asking or scrolling.

## Goals

- The list matches Claude Code's own task list, including changes by subagents.
- The pane widens for longer task names and narrows when they are gone.
- The pane stays open when the list is empty and shows "No tasks".

## Non-goals

- Creating, editing or completing tasks from the pane.
- Showing background jobs or tasks from other sessions.

## Must not happen

- Showing a stale list as if it were current.
- Using model tokens to keep the list up to date.
- Reopening the pane after the user has closed it.

## Approaches

1. **Listen for task changes and re-read the list (chosen).** Immediate, and
   uses documented plugin features. Needs two triggers for one refresh.
2. **Read the task files on disk.** Simplest, but the format is internal and
   can change with any Claude Code release.
3. **A separate terminal split.** Works without fullscreen mode, but relies on
   the same internal files, must work out which session to follow, and is not a
   Claude Code plugin.

## Behaviour

### Data

- One refresh function calls the `TaskList` tool and replaces the stored list.
- It runs when the session starts, after every successful `TaskCreate` or
  `TaskUpdate`, and every two seconds. The timer catches changes made without a
  tool call, such as Claude Code clearing a finished list.
- Calling `TaskList` from the plugin adds nothing to the transcript, shows no
  permission prompt and uses no model tokens.
- An unchanged list causes no redraw.
- If the task tools are unavailable, the pane says so and names
  `CLAUDE_CODE_ENABLE_TODO_TOOLS=1`. If a refresh fails after one has worked,
  the last list stays visible with a note that it may be out of date.

### Display

```
Tasks 1/3
✔ 1.1 - pane - Read task list
▶ 1.2 - pane - Fit width to names
○ 1.3 - pane - Test narrow windows
```

- The heading counts completed tasks out of all tasks.
- Tasks keep the order Claude Code returns. Completed tasks are dimmed and the
  running task is highlighted.
- Names too long for the widest pane wrap onto the next line.
- A list taller than the pane scrolls.

### Width

- The wanted width is the longest row, including its status mark.
- Claude Code limits a docked pane to between 24 columns and 45% of the
  terminal.
- The plugin asks for a new width only when the wanted width changes.
- A width the user sets by dragging takes priority over automatic sizing.

### Opening and closing

- The pane opens when a session starts. Claude Code shows it unasked from 144
  columns, or from 110 once the user has opened it with the command.
- `/tasks-pane` opens it on request.
- A pane the user closes stays closed for the rest of the session, including
  after a plugin reload, until `/tasks-pane` is used.

## Code layout

- `hooks/register.tsx`: refreshing, opening and closing, the command, and
  drawing the pane.
- `hooks/taskText.ts`: status marks, texts, and width measurement. It counts
  East Asian characters and emoji as two cells.
- `types/index.d.ts`: the values the plugin keeps for the session.
- `tests/`: tests for both modules, run with `claude plugin test .`.
