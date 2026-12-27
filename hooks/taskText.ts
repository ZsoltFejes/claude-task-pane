import type { PaneTask, TaskStatus, TaskView } from '../types'

export const EMPTY_LIST_TEXT = 'No tasks'
export const LOADING_TEXT = 'Loading tasks…'
export const OUTDATED_TEXT = 'May be out of date'
export const TASK_TOOLS_SETTING = 'CLAUDE_CODE_ENABLE_TODO_TOOLS=1'
export const UNAVAILABLE_LINES: readonly string[] = [
  'Cannot read the task list.',
  'If the task tools are off, set',
  TASK_TOOLS_SETTING,
  'and restart Claude Code.',
]

// Claude Code never docks a pane narrower than this.
const MINIMUM_PANE_COLUMNS = 24

const STATUS_MARKS: Record<TaskStatus, string> = {
  pending: '○',
  in_progress: '▶',
  completed: '✔',
}

// Characters that add no width of their own: combining marks, joiners and
// variation selectors.
const ZERO_WIDTH_CHARACTER = /^[\p{Mark}\u200B-\u200D\uFE00-\uFE0F]$/u

// Characters a terminal draws two cells wide: East Asian scripts, full-width
// forms and emoji that are drawn as pictures by default.
const DOUBLE_WIDTH_CHARACTER =
  /^[\u1100-\u115F\u2E80-\u303E\u3041-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6\u{20000}-\u{3FFFD}\p{Emoji_Presentation}]$/u

export function statusMark(status: TaskStatus): string {
  return STATUS_MARKS[status]
}

/** A task name on one line, so a line break in it cannot split its row. */
export function singleLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

export function headingText(tasks: readonly PaneTask[]): string {
  const completedCount = tasks.filter(task => task.status === 'completed').length
  return `Tasks ${completedCount}/${tasks.length}`
}

/** How many terminal cells the text takes up on one line. */
export function terminalColumns(text: string): number {
  let columns = 0
  for (const character of text) {
    if (ZERO_WIDTH_CHARACTER.test(character)) continue
    columns += DOUBLE_WIDTH_CHARACTER.test(character) ? 2 : 1
  }
  return columns
}

/** The pane width that shows every row of the view without wrapping. */
export function wantedPaneColumns(view: TaskView): number {
  if (view.condition === 'unavailable') {
    return Math.max(MINIMUM_PANE_COLUMNS, ...UNAVAILABLE_LINES.map(terminalColumns))
  }
  const taskRows = view.tasks.map(task => `${statusMark(task.status)} ${task.subject}`)
  const rows = [...taskRows, headingText(view.tasks), OUTDATED_TEXT]
  return Math.max(MINIMUM_PANE_COLUMNS, ...rows.map(terminalColumns))
}
