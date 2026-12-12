export type OrchestrationOverviewTaskStatus =
  | 'pending'
  | 'ready'
  | 'dispatched'
  | 'completed'
  | 'failed'
  | 'blocked'

/** `blocked_on_prompt`: a prompt only a person can answer holds the session, and its mail with it. */
export type OrchestrationOverviewState =
  | 'working'
  | 'idle'
  | 'blocked_on_prompt'
  | 'error'
  | 'stopped'
  | 'unknown'

export type OrchestrationOverviewStateCounts = Record<OrchestrationOverviewState, number>

export type OrchestrationOverviewSession = {
  /** `orca_session_id:<id>` when the session has one. */
  sessionId: string | null
  handle: string | null
  agent: string | null
  state: OrchestrationOverviewState
  /** What the open prompt asks, when the host knows; set only while `blocked_on_prompt`. */
  prompt: string | null
  /** An orchestration question still unanswered: the one a worker asked, or the oldest one a
   *  coordinator owes. Its id answers it with `orca orchestration reply --id`. */
  pendingQuestion: string | null
  pendingQuestionId: string | null
  effectiveModel: string | null
  effectiveEffort: string | null
  unreadMessages: number
  /** Unread mail an open prompt holds back; zero unless `blocked_on_prompt`. */
  queuedBehindPromptCount: number
  lastActivityAt: string | null
}

export type OrchestrationOverviewCoordinator = OrchestrationOverviewSession & {
  role: 'coordinator'
}

export type OrchestrationOverviewWorker = OrchestrationOverviewSession & {
  role: 'worker'
  dispatchId: string
  taskId: string
  taskTitle: string | null
  workspace: string | null
  worktreePath: string | null
  /** `local`, or the execution host's id. */
  host: string
  liveness: 'live' | 'unverifiable' | 'exited'
}

export type OrchestrationOverviewRun = {
  runId: string
  objective: string
  /** `active`: open Tasks, a running Dispatch, or unread coordinator mail. */
  status: 'active' | 'idle'
  coordinator: OrchestrationOverviewCoordinator
  tasks: Record<OrchestrationOverviewTaskStatus, number>
  workers: OrchestrationOverviewWorker[]
}

export type OrchestrationOverview = {
  summary: {
    activeRuns: number
    coordinators: OrchestrationOverviewStateCounts
    workers: OrchestrationOverviewStateCounts
    queuedBehindPrompt: number
  }
  runs: OrchestrationOverviewRun[]
  /** Set when a cap left Runs or workers out; names what to narrow with. */
  truncated?: string
}
