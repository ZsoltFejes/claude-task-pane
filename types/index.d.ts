export type TaskStatus = 'pending' | 'in_progress' | 'completed'

export type PaneTask = {
  id: string
  subject: string
  status: TaskStatus
}

export type TaskView = {
  /**
   * `loading` until the first read ends, `ready` while the tasks are current,
   * `outdated` when the last read failed after an earlier one worked, and
   * `unavailable` when no read has worked yet.
   */
  condition: 'loading' | 'ready' | 'outdated' | 'unavailable'
  tasks: PaneTask[]
}

declare module 'claude-code' {
  interface PluginState {
    'task-pane': {
      taskView: Shaped<TaskView>
      isClosedByUser: boolean
    }
  }
}
