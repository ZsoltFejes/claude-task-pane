# task-pane

A Claude Code plugin that keeps the session's task list in a pane beside the
chat. The pane follows task changes, sorts tasks by number, shows progress in a
bar at the top and sizes itself to the longest task name.

```
Tasks 1/3
████████░░░░░░░░░░░░░░░░
✔ 1.1 - pane - Read task list
▶ 1.2 - pane - Fit width to names
○ 1.3 - pane - Test narrow windows
```

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install task-pane --marketplace ZsoltFejes/claude-task-pane
```

## Requirements

- Claude Code's task tools. On models that do not have them by default, set
  `CLAUDE_CODE_ENABLE_TODO_TOOLS=1`.
- Fullscreen mode (`/tui fullscreen`) for the pane to sit on the right. In the
  classic view Claude Code places it above the prompt.

## Use

- The pane opens with each session in a terminal at least 144 columns wide.
- `/tasks-pane` opens it on request, including in narrower terminals. After
  that it opens by itself from 110 columns.
- Close it with the `✕` in its corner. It stays closed for the rest of the
  session unless `/tasks-pane` is used.
- Drag its edge to set a width. That width then replaces automatic sizing.
- Claude Code also shows a task list under the chat. `ctrl+t` hides it.

Claude Code limits the pane to between 24 columns and 45% of the terminal.
Longer names wrap, and a list taller than the pane scrolls.

### Order

Tasks whose name starts with a number and ` - `, such as `1.2 - pane - Fit
width`, are sorted by that number: 0, 1, 1.1, 1.2, 1.10, 2. Other tasks follow.
Tasks without a number, or with the same number, keep the order Claude Code
returns them in.

### Progress

The bar shows completed tasks out of all tasks in the list. A task named exactly
`0 - GLOBAL - WORK UNATTENDED ACTIVE` is listed but not counted. With no
task to count, there is no bar.

## Develop

```
claude --plugin-dir .      # run a session with the plugin from this folder
claude plugin test .       # run the tests
claude plugin validate .   # check the manifests and hooks
```

Claude Code writes the API types to `.claude-plugin/types/` when it loads the
plugin from this folder. After that, `tsc -p .` type-checks it with TypeScript
5.4 or later.
