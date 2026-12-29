import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { PaneTask, TaskView } from '../types'
import {
  EMPTY_LIST_TEXT,
  LOADING_TEXT,
  OUTDATED_TEXT,
  UNAVAILABLE_LINES,
  singleLine,
  sortTasksByNumber,
  statusMark,
  taskProgress,
  wantedPaneColumns,
} from './taskText'

const PANE_ID = 'task-pane'
const PANE_TITLE = 'Tasks'
const COMMAND_NAME = 'tasks-pane'
const REFRESH_INTERVAL_MILLISECONDS = 2000

// The shape tag makes a reloaded plugin ignore a view stored in an older form.
const taskView = atom(
  { plugin: 'task-pane', key: 'taskView' } as const,
  { condition: 'loading', tasks: [] },
  { shape: 'task-view-1' },
)
const isClosedByUser = atom({ plugin: 'task-pane', key: 'isClosedByUser' } as const, false)

let refreshTimer: Timer | undefined
let startedRefreshCount = 0
let newestAppliedRefresh = 0
let requestedPaneColumns: number | undefined

/** The current tasks in display order, or undefined when Claude Code could not list them. */
async function readTasks($: EngineInterface): Promise<PaneTask[] | undefined> {
  try {
    const answer = await $.tool.call({ tool: 'TaskList' })
    if (answer.deny !== undefined || answer.isError) return undefined
    const tasks = answer.result.tasks.map(task => ({
      id: task.id,
      subject: singleLine(task.subject),
      status: task.status,
    }))
    return sortTasksByNumber(tasks)
  } catch {
    // The call throws when the task tools are off or no session is attached.
    return undefined
  }
}

async function openPane($: EngineInterface, view: TaskView): Promise<string | undefined> {
  const columns = wantedPaneColumns(view)
  const opened = await $.ui.open({ id: PANE_ID, title: PANE_TITLE, columns })
  requestedPaneColumns = columns
  return opened.isPlaced ? undefined : opened.reason
}

/** Asks for a new width, but only for a pane that is still open. */
async function fitPaneWidth($: EngineInterface, view: TaskView): Promise<void> {
  if (wantedPaneColumns(view) === requestedPaneColumns) return
  const openPanes = await $.ui.panes()
  if (openPanes.some(pane => pane.id === PANE_ID)) await openPane($, view)
}

async function refreshTaskView($: EngineInterface): Promise<void> {
  startedRefreshCount += 1
  const thisRefresh = startedRefreshCount
  const tasks = await readTasks($)

  // The timer and a task change can overlap. Whichever read started last has
  // the newest list, so an older read that finishes later is dropped.
  if (thisRefresh < newestAppliedRefresh) return
  newestAppliedRefresh = thisRefresh

  const previousView = await read($, taskView)
  const hasEarlierList =
    previousView.condition === 'ready' || previousView.condition === 'outdated'
  const nextView: TaskView =
    tasks !== undefined
      ? { condition: 'ready', tasks }
      : hasEarlierList
        ? { condition: 'outdated', tasks: previousView.tasks }
        : { condition: 'unavailable', tasks: [] }

  // Writing the state redraws the pane, so an unchanged view is not written.
  if (JSON.stringify(nextView) !== JSON.stringify(previousView)) {
    await update($, taskView, () => nextView)
  }
  await fitPaneWidth($, nextView)
}

/** Refreshes without letting a failure reach the caller's own work. */
async function refreshSafely($: EngineInterface): Promise<void> {
  try {
    await refreshTaskView($)
  } catch (error) {
    $.ui.log(`Task list refresh failed: ${String(error)}`)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    if (!e.isInteractive) return started

    await $.command.register({
      name: COMMAND_NAME,
      description: 'Open the task list pane beside the chat',
    })
    await refreshSafely($)

    // Reloading the plugin starts it again within the same session, which must
    // not bring back a pane the user closed.
    if (!(await read($, isClosedByUser))) await openPane($, await read($, taskView))

    refreshTimer?.cancel()
    refreshTimer = $.clock.every(REFRESH_INTERVAL_MILLISECONDS, () => void refreshSafely($))
    return started
  })

  on('tool.call', { tool: 'TaskCreate' }, async ($, e, next) => {
    const answer = await next(e)
    await refreshSafely($)
    return answer
  })

  on('tool.call', { tool: 'TaskUpdate' }, async ($, e, next) => {
    const answer = await next(e)
    await refreshSafely($)
    return answer
  })

  on('command.run', { command: COMMAND_NAME }, async $ => {
    await update($, isClosedByUser, () => false)
    await refreshSafely($)
    const reasonNotShown = await openPane($, await read($, taskView))
    return {
      text:
        reasonNotShown === undefined
          ? 'Task pane opened.'
          : `Task pane is waiting to be shown: ${reasonNotShown}`,
    }
  })

  on('ui.close', { id: PANE_ID }, async ($, e, next) => {
    const closed = await next(e)
    if (e.origin.kind === 'person') await update($, isClosedByUser, () => true)
    return closed
  })

  on('ui.render', { component: 'Pane', requestId: PANE_ID }, async ($, e) => {
    const { Box, Progress, Text } = $.ui.resolve(e)
    const view = await read($, taskView)

    if (view.condition === 'loading') return <Text dimColor>{LOADING_TEXT}</Text>
    if (view.condition === 'unavailable') {
      return (
        <Box flexDirection="column">
          {UNAVAILABLE_LINES.map(line => (
            <Text color="warning">{line}</Text>
          ))}
        </Box>
      )
    }

    const progress = taskProgress(view.tasks)
    return (
      <Box flexDirection="column">
        {view.condition === 'outdated' && <Text color="warning">{OUTDATED_TEXT}</Text>}
        {view.tasks.length === 0 && <Text dimColor>{EMPTY_LIST_TEXT}</Text>}
        {progress !== undefined && (
          <Progress
            label={PANE_TITLE}
            value={progress.completedCount}
            max={progress.totalCount}
            valueText={`${progress.completedCount}/${progress.totalCount}`}
          />
        )}
        <Box flexDirection="column" overflowY="scroll">
          {view.tasks.map(task => (
            <Box key={task.id} flexDirection="row" gap={1}>
              <Box flexShrink={0}>
                <Text
                  dimColor={task.status === 'completed'}
                  color={task.status === 'in_progress' ? 'claude' : undefined}
                >
                  {statusMark(task.status)}
                </Text>
              </Box>
              <Box flexShrink={1}>
                <Text
                  dimColor={task.status === 'completed'}
                  color={task.status === 'in_progress' ? 'claude' : undefined}
                  weight={task.status === 'in_progress' ? 'bold' : 'regular'}
                >
                  {task.subject}
                </Text>
              </Box>
            </Box>
          ))}
        </Box>
      </Box>
    )
  })
}
