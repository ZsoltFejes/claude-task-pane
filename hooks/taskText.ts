import type { PaneTask, TaskStatus, TaskView } from '../types'

export type TaskProgress = {
  completedCount: number
  totalCount: number
}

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

// Marks that unattended mode is on. It is not work, so progress leaves it out.
const UNATTENDED_MODE_SUBJECT = '0 - GLOBAL - WORK UNATTENDED ACTIVE'

// The separator is required, so "3 failing tests" does not count as numbered.
const TASK_NUMBER = /^(\d+(?:\.\d+)*) - /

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

/** The parts of a task's number, so [1, 10] for "1.10 - …", if it has one. */
function taskNumberParts(subject: string): number[] | undefined {
  const taskNumber = TASK_NUMBER.exec(subject)?.[1]
  return taskNumber?.split('.').map(Number)
}

function compareTaskNumbers(
  first: readonly number[] | undefined,
  second: readonly number[] | undefined,
): number {
  if (first === undefined || second === undefined) {
    return Number(first === undefined) - Number(second === undefined)
  }
  const longestLength = Math.max(first.length, second.length)
  for (let index = 0; index < longestLength; index += 1) {
    // A missing part counts as lower than any real one, so 1 comes before 1.0.
    const difference = (first[index] ?? -1) - (second[index] ?? -1)
    if (difference !== 0) return difference
  }
  return 0
}

/**
 * The tasks by number, part by part, so 1.2 comes before 1.10. Tasks without a
 * number go last. Tasks that compare equal keep their given order.
 */
export function sortTasksByNumber(tasks: readonly PaneTask[]): PaneTask[] {
  return [...tasks].sort((first, second) =>
    compareTaskNumbers(taskNumberParts(first.subject), taskNumberParts(second.subject)),
  )
}

/** How many tasks are completed, or undefined when there is none to count. */
export function taskProgress(tasks: readonly PaneTask[]): TaskProgress | undefined {
  const countedTasks = tasks.filter(task => task.subject !== UNATTENDED_MODE_SUBJECT)
  if (countedTasks.length === 0) return undefined
  return {
    completedCount: countedTasks.filter(task => task.status === 'completed').length,
    totalCount: countedTasks.length,
  }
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
  const rows = [...taskRows, OUTDATED_TEXT]
  return Math.max(MINIMUM_PANE_COLUMNS, ...rows.map(terminalColumns))
}
