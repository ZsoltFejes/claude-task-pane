import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'
import type { MockClock } from 'claude-code/testing'

import type { PaneTask } from '../types'

const PANE = {
  plugin: 'task-pane',
  component: 'Pane',
  requestId: 'task-pane',
  props: {
    title: 'Tasks',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

const INTERACTIVE_START = { cwd: '/', surface: 'terminal', isInteractive: true } as const

type FakeSession = {
  clock: MockClock
  /** The list Claude Code holds; undefined makes TaskList fail. */
  tasks: PaneTask[] | undefined
  isPaneOpen: boolean
  /** The width asked for by each `ui.open`, in order. */
  openedColumns: (number | undefined)[]
}

/** Stands in for Claude Code beneath the plugin. */
function fakeSession(on: On, tasks: PaneTask[] | undefined): FakeSession {
  const session: FakeSession = {
    clock: mock.clock(on),
    tasks,
    isPaneOpen: false,
    openedColumns: [],
  }
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'tasks-pane' } }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.open', (_, e) => {
    session.isPaneOpen = true
    session.openedColumns.push(e.columns)
    return { value: { isPlaced: true } }
  })
  on('ui.close', () => {
    session.isPaneOpen = false
    return { value: undefined }
  })
  on('ui.panes', () => ({
    value: session.isPaneOpen
      ? [{ id: 'task-pane', title: 'Tasks', isShown: true, isFocused: false, isPlaced: true }]
      : [],
  }))
  on('tool.call', (_, e) => {
    if (e.tool !== 'TaskList') return { result: {} }
    if (session.tasks === undefined) return { deny: 'no task tools' }
    return { result: { tasks: session.tasks.map(task => ({ ...task, blockedBy: [] })) } }
  })
  return session
}

const RUNNING_TASK: PaneTask = { id: '1', subject: 'Read task list', status: 'in_progress' }
const LONG_TASK: PaneTask = { id: '2', subject: 'x'.repeat(40), status: 'pending' }

test('an empty list keeps the pane open with "No tasks"', async ($, on) => {
  const session = fakeSession(on, [])
  await $.session.start(INTERACTIVE_START)

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /^No tasks$/ })).toBeDefined()
  expect(session.openedColumns).toEqual([24])
  await ui.unmount()
})

test('tasks are drawn with progress and status marks on every surface', async ($, on) => {
  fakeSession(on, [{ id: '0', subject: 'First', status: 'completed' }, RUNNING_TASK, LONG_TASK])
  await $.session.start(INTERACTIVE_START)

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    // Only mobile is handed a Progress; the others get it as Text and Box.
    const progressType = surface === 'mobile' ? 'Progress' : 'Text'
    expect(await ui.find({ type: progressType, text: /^Tasks 1\/3$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^✔$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^▶$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^○$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^Read task list$/ })).toBeDefined()
    await ui.unmount()
  }
})

test('tasks are drawn in the order of their numbers', async ($, on) => {
  fakeSession(on, [
    { id: '1', subject: '1.10 - c', status: 'pending' },
    { id: '2', subject: '1.2 - b', status: 'completed' },
    { id: '3', subject: '0 - a', status: 'in_progress' },
  ])
  await $.session.start(INTERACTIVE_START)

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const subjects = await ui.findAll({ type: 'Text', text: / - [abc]$/ })
  expect(subjects.map(subject => subject.text)).toEqual(['0 - a', '1.2 - b', '1.10 - c'])
  await ui.unmount()
})

test('the progress bar fills by the share of completed tasks', async ($, on) => {
  fakeSession(on, [
    { id: '1', subject: 'First', status: 'completed' },
    { id: '2', subject: 'Second', status: 'pending' },
  ])
  await $.session.start(INTERACTIVE_START)

  const ui = await $.ui.mount({ ...PANE, surface: 'mobile' })
  const progress = await ui.find({ type: 'Progress' })
  expect(progress?.props.value).toBe(0.5)
  await ui.unmount()
})

test('the unattended mode task alone is drawn without a progress bar', async ($, on) => {
  const subject = '0 - GLOBAL - WORK UNATTENDED ACTIVE'
  fakeSession(on, [{ id: '1', subject, status: 'in_progress' }])
  await $.session.start(INTERACTIVE_START)

  const ui = await $.ui.mount({ ...PANE, surface: 'mobile' })
  expect(await ui.find({ type: 'Text', text: subject })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^No tasks$/ })).toBeUndefined()
  expect(await ui.find({ type: 'Progress' })).toBeUndefined()
  await ui.unmount()
})

test('a task change shows at once and widens the pane, then it narrows', async ($, on) => {
  const session = fakeSession(on, [RUNNING_TASK])
  await $.session.start(INTERACTIVE_START)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  session.tasks = [RUNNING_TASK, LONG_TASK]
  await $.tool.call({ tool: 'TaskCreate', subject: LONG_TASK.subject, description: '' })
  expect(await ui.find({ type: 'Text', text: /^x{40}$/ })).toBeDefined()
  expect(session.openedColumns).toEqual([24, 42])

  session.tasks = [RUNNING_TASK]
  await $.tool.call({ tool: 'TaskUpdate', taskId: '2', status: 'deleted' })
  expect(await ui.find({ type: 'Text', text: /^x{40}$/ })).toBeUndefined()
  expect(session.openedColumns).toEqual([24, 42, 24])
  await ui.unmount()
})

test('a subagent task change refreshes the pane', async ($, on) => {
  const session = fakeSession(on, [])
  await $.session.start(INTERACTIVE_START)
  session.tasks = [RUNNING_TASK]
  await $.tool.call({ tool: 'TaskCreate', subject: 'x', description: '', agentId: 'agent-1' })

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /^Read task list$/ })).toBeDefined()
  await ui.unmount()
})

test('the timer picks up a list cleared without a tool call', async ($, on) => {
  const session = fakeSession(on, [LONG_TASK])
  await $.session.start(INTERACTIVE_START)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  session.tasks = []
  await session.clock.advance(2000)
  expect(await ui.find({ type: 'Text', text: /^No tasks$/ })).toBeDefined()
  expect(session.openedColumns).toEqual([42, 24])
  await ui.unmount()
})

test('an unchanged list writes no state and asks for no new width', async ($, on) => {
  const session = fakeSession(on, [RUNNING_TASK])
  let stateWriteCount = 0
  on('state.set', ($, e, next) => {
    stateWriteCount += 1
    return next(e)
  })
  await $.session.start(INTERACTIVE_START)
  const writesAfterStart = stateWriteCount

  await session.clock.advance(10000)
  expect(stateWriteCount).toBe(writesAfterStart)
  expect(session.openedColumns).toEqual([24])
})

test('a failed read keeps the last list, marked as outdated, until one works', async ($, on) => {
  const session = fakeSession(on, [RUNNING_TASK])
  await $.session.start(INTERACTIVE_START)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  session.tasks = undefined
  await session.clock.advance(2000)
  expect(await ui.find({ type: 'Text', text: /^May be out of date$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Read task list$/ })).toBeDefined()

  session.tasks = [RUNNING_TASK]
  await session.clock.advance(2000)
  expect(await ui.find({ type: 'Text', text: /^May be out of date$/ })).toBeUndefined()
  await ui.unmount()
})

test('missing task tools are named in the pane', async ($, on) => {
  const session = fakeSession(on, undefined)
  await $.session.start(INTERACTIVE_START)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(
    await ui.find({ type: 'Text', text: /^CLAUDE_CODE_ENABLE_TODO_TOOLS=1$/ }),
  ).toBeDefined()
  // Wide enough to keep the setting in one piece, so it can be copied.
  expect(session.openedColumns).toEqual([31])
  await ui.unmount()
})

test('a pane the user closed stays closed until the command opens it', async ($, on) => {
  const session = fakeSession(on, [RUNNING_TASK])
  // The test kit cannot close a pane as a person, so these hooks answer what
  // that close leaves behind, until the plugin writes a value of its own.
  let isCloseRemembered = false
  on('state.get', { plugin: 'task-pane', key: 'isClosedByUser' }, (_, e, next) =>
    isCloseRemembered ? { value: { value: true, version: 1 } } : next(e),
  )
  on('state.set', { plugin: 'task-pane', key: 'isClosedByUser' }, (_, e, next) => {
    isCloseRemembered = false
    return next(e)
  })
  await $.session.start(INTERACTIVE_START)
  session.isPaneOpen = false
  isCloseRemembered = true

  session.tasks = [LONG_TASK]
  await session.clock.advance(2000)
  // A plugin reload raises session.start again within the same session.
  await $.session.start(INTERACTIVE_START)
  expect(session.isPaneOpen).toBe(false)

  await $.command.run({
    command: 'tasks-pane',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 200 },
  })
  expect(session.isPaneOpen).toBe(true)
  expect(session.openedColumns).toEqual([24, 42])
})

test('a session without a person at the prompt opens nothing', async ($, on) => {
  const session = fakeSession(on, [RUNNING_TASK])
  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  await session.clock.advance(4000)
  expect(session.openedColumns).toEqual([])
})
