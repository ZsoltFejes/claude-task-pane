import { expect, test } from 'claude-code/testing'

import {
  singleLine,
  sortTasksByNumber,
  taskProgress,
  terminalColumns,
  wantedPaneColumns,
} from '../hooks/taskText'
import type { PaneTask } from '../types'

function pendingTask(subject: string): PaneTask {
  return { id: '1', subject, status: 'pending' }
}

test('text width counts terminal cells', () => {
  expect(terminalColumns('abc')).toBe(3)
  expect(terminalColumns('✔ done')).toBe(6)
  expect(terminalColumns('日本')).toBe(4)
  expect(terminalColumns('e\u0301')).toBe(1)
  expect(terminalColumns('🚀')).toBe(2)
})

test('a task name is kept on one line', () => {
  expect(singleLine('  first\n second\tthird ')).toBe('first second third')
})

function sortedSubjects(subjects: string[]): string[] {
  return sortTasksByNumber(subjects.map(pendingTask)).map(task => task.subject)
}

test('tasks are sorted by each part of their number', () => {
  expect(
    sortedSubjects(['2 - e', '1.10 - d', '1.2 - c', '8.2.4 - f', '1.1 - b', '0 - top', '1 - a']),
  ).toEqual(['0 - top', '1 - a', '1.1 - b', '1.2 - c', '1.10 - d', '2 - e', '8.2.4 - f'])
})

test('tasks without a number follow the numbered ones in their given order', () => {
  const unnumberedSubjects = ['Zebra', '3 failing tests', 'Fix 0.5 - x', '0 -x', 'Apple']
  expect(sortedSubjects([...unnumberedSubjects, '2 - b', '1 - a'])).toEqual([
    '1 - a',
    '2 - b',
    ...unnumberedSubjects,
  ])
})

test('a number comes before the same number with more parts', () => {
  expect(sortedSubjects(['1.0 - b', '1 - a'])).toEqual(['1 - a', '1.0 - b'])
})

test('tasks with the same number keep their given order', () => {
  expect(sortedSubjects(['1.1 - second', '1.1 - first', '1 - a'])).toEqual([
    '1 - a',
    '1.1 - second',
    '1.1 - first',
  ])
})

test('sorting leaves the given list unchanged', () => {
  const tasks: PaneTask[] = [pendingTask('2 - b'), pendingTask('1 - a')]
  sortTasksByNumber(tasks)
  expect(tasks.map(task => task.subject)).toEqual(['2 - b', '1 - a'])
})

const UNATTENDED_SUBJECT = '0 - GLOBAL - WORK UNATTENDED ACTIVE'

test('progress counts completed tasks out of all tasks', () => {
  const tasks: PaneTask[] = [
    { id: '1', subject: 'a', status: 'completed' },
    { id: '2', subject: 'b', status: 'in_progress' },
    { id: '3', subject: 'c', status: 'pending' },
  ]
  expect(taskProgress(tasks)).toEqual({ completedCount: 1, totalCount: 3 })
})

test('progress leaves out the unattended mode task in every status', () => {
  for (const status of ['pending', 'in_progress', 'completed'] as const) {
    const tasks: PaneTask[] = [
      { id: '1', subject: UNATTENDED_SUBJECT, status },
      { id: '2', subject: '0 - GLOBAL - Other', status: 'completed' },
      { id: '3', subject: '1 - a', status: 'pending' },
    ]
    expect(taskProgress(tasks)).toEqual({ completedCount: 1, totalCount: 2 })
  }
})

test('progress counts tasks whose name only resembles the unattended mode task', () => {
  const tasks = [`${UNATTENDED_SUBJECT} soon`, UNATTENDED_SUBJECT.toLowerCase()].map(pendingTask)
  expect(taskProgress(tasks)).toEqual({ completedCount: 0, totalCount: 2 })
})

test('there is no progress without a task to count', () => {
  expect(taskProgress([])).toBeUndefined()
  expect(taskProgress([pendingTask(UNATTENDED_SUBJECT)])).toBeUndefined()
})

test('the wanted width follows the longest row and has a minimum', () => {
  expect(wantedPaneColumns({ condition: 'ready', tasks: [] })).toBe(24)
  expect(wantedPaneColumns({ condition: 'ready', tasks: [pendingTask('short')] })).toBe(24)
  // The status mark and the space after it add two cells.
  expect(wantedPaneColumns({ condition: 'ready', tasks: [pendingTask('x'.repeat(40))] })).toBe(42)
})
