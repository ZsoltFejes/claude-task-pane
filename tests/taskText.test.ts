import { expect, test } from 'claude-code/testing'

import { headingText, singleLine, terminalColumns, wantedPaneColumns } from '../hooks/taskText'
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

test('the heading counts completed tasks out of all tasks', () => {
  const tasks: PaneTask[] = [
    { id: '1', subject: 'a', status: 'completed' },
    { id: '2', subject: 'b', status: 'in_progress' },
    { id: '3', subject: 'c', status: 'pending' },
  ]
  expect(headingText(tasks)).toBe('Tasks 1/3')
})

test('the wanted width follows the longest row and has a minimum', () => {
  expect(wantedPaneColumns({ condition: 'ready', tasks: [] })).toBe(24)
  expect(wantedPaneColumns({ condition: 'ready', tasks: [pendingTask('short')] })).toBe(24)
  // The status mark and the space after it add two cells.
  expect(wantedPaneColumns({ condition: 'ready', tasks: [pendingTask('x'.repeat(40))] })).toBe(42)
})
