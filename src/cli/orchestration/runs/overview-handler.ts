import type { CommandHandler } from '../../dispatch/dispatch'
import { getPresentStringFlag } from '../../arguments/flags'
import { RuntimeClientError } from '../../runtime/connection/types'
import { formatFieldPairs, printOrchestrationResult } from '../agent-view'
import { abbreviateOrchestrationText } from '../../../shared/orchestration/orchestration-task-summary'
import type {
  OrchestrationOverview,
  OrchestrationOverviewSession,
  OrchestrationOverviewWorker
} from '../../../shared/orchestration/overview/orchestration-overview'

export const ORCHESTRATION_OVERVIEW_HANDLER: Record<string, CommandHandler> = {
  'orchestration overview': async ({ flags, client, json }) => {
    const run = getPresentStringFlag(flags, 'run')
    const result = await client
      .call<OrchestrationOverview>('orchestration.overview', {
        ...(run ? { run } : {}),
        ...(flags.has('active-only') ? { activeOnly: true } : {})
      })
      .catch((error: unknown) => {
        if (error instanceof RuntimeClientError && error.code === 'method_not_found') {
          throw new RuntimeClientError(
            'incompatible_runtime',
            'This Orca host does not support orchestration overview yet. Update Orca on that host, or use orchestration run-list and worker-list.'
          )
        }
        throw error
      })
    printOrchestrationResult(result, json, { fields: (r) => r, text: formatOverviewText })
  }
}

function formatOverviewText(overview: OrchestrationOverview): string {
  const { summary } = overview
  const lines = [
    formatFieldPairs({
      activeRuns: summary.activeRuns,
      coordinators: nonZero(summary.coordinators),
      workers: nonZero(summary.workers),
      queuedBehindPrompt: summary.queuedBehindPrompt
    })
  ]
  for (const run of overview.runs) {
    lines.push(
      formatFieldPairs({
        run: run.runId,
        status: run.status,
        tasks: nonZero(run.tasks),
        objective: abbreviateOrchestrationText(run.objective)
      }),
      `  ${formatFieldPairs({ coordinator: run.coordinator.state, ...sessionFields(run.coordinator) })}`,
      ...run.workers.map((worker) => `  ${formatFieldPairs(workerFields(worker))}`)
    )
  }
  if (overview.truncated) {
    lines.push(overview.truncated)
  }
  return lines.join('\n')
}

function workerFields(worker: OrchestrationOverviewWorker) {
  return {
    worker: worker.dispatchId,
    state: worker.state,
    task: worker.taskTitle ?? undefined,
    liveness: worker.liveness,
    host: worker.host,
    path: worker.worktreePath ?? undefined,
    ...sessionFields(worker)
  }
}

function sessionFields(session: OrchestrationOverviewSession) {
  return {
    agent: session.agent ?? undefined,
    model: session.effectiveModel ?? undefined,
    effort: session.effectiveEffort ?? undefined,
    prompt: session.prompt ?? undefined,
    unread: session.unreadMessages || undefined,
    queued: session.queuedBehindPromptCount || undefined,
    question: session.pendingQuestionId ?? undefined,
    session: session.sessionId ?? session.handle ?? undefined,
    lastActivityAt: session.lastActivityAt ?? undefined
  }
}

function nonZero(counts: Record<string, number>): string {
  const entries = Object.entries(counts).filter(([, count]) => count > 0)
  return entries.length ? entries.map(([name, count]) => `${name}:${count}`).join(',') : 'none'
}
