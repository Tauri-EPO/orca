import type { OrcaRuntimeService } from '../../../../orca-runtime'
import type { OrchestrationDb } from '../../../../orchestration/db/orchestration-db'
import type { RunRow } from '../../../../orchestration/db/orchestration-records'
import { currentRunCoordinatorOrcaSessionId } from '../../../../orchestration/db/runs/run-coordinator-orca-session'
import { structuredSessionMailTarget } from '../../../../orchestration/mailbox/routing/structured-session-mail-target'
import { chatAssigneeSessionId } from '../../../../orchestration/workers/lifecycle/chat-assignee'
import { getStructuredAgentSessionHost } from '../../../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { chatPaneKey } from '../../../../../../shared/agent-session/view/structured-agent-session-projection'
import type { AgentSessionStatusSummary } from '../../../../../../shared/agent-session/agent-session-wire'
import type { AgentStatusState } from '../../../../../../shared/agent-status/contracts/agent-status-types'
import type { FleetAgentStatusEvidence } from '../../../../../../shared/orchestration/fleet/orchestration-fleet-agent-status-evidence'
import type { OrchestrationFleetWorker } from '../../../../../../shared/orchestration/fleet/orchestration-fleet-projection'
import { isStructuredWorkerHandle } from '../../../../../../shared/orchestration/workers/structured-worker-handle'
import { abbreviateOrchestrationText } from '../../../../../../shared/orchestration/orchestration-task-summary'
import type {
  OrchestrationOverviewSession,
  OrchestrationOverviewState
} from '../../../../../../shared/orchestration/overview/orchestration-overview'

export type LiveFacts = Pick<
  OrchestrationOverviewSession,
  'agent' | 'state' | 'prompt' | 'effectiveModel' | 'effectiveEffort' | 'lastActivityAt'
>

const NO_FACTS: LiveFacts = {
  agent: null,
  state: 'unknown',
  prompt: null,
  effectiveModel: null,
  effectiveEffort: null,
  lastActivityAt: null
}

const ACTIVITY_STATE: Record<AgentStatusState | 'unknown', OrchestrationOverviewState> = {
  working: 'working',
  blocked: 'blocked_on_prompt',
  waiting: 'blocked_on_prompt',
  done: 'idle',
  unknown: 'unknown'
}

export async function workerFacts(
  runtime: OrcaRuntimeService,
  db: OrchestrationDb,
  projection: OrchestrationFleetWorker,
  identity: { handle: string | null; orcaSessionId: string | null }
): Promise<LiveFacts> {
  const failed = projection.outcome === 'failed'
  const observed: LiveFacts = {
    agent: projection.provider?.id ?? null,
    state: ACTIVITY_STATE[projection.stage.activity],
    prompt: null,
    effectiveModel: projection.provider?.model ?? null,
    effectiveEffort: null,
    lastActivityAt: isoTime(projection.evidence.lastObservedAt)
  }
  if (projection.liveness.verdict === 'exited') {
    return { ...observed, state: failed ? 'error' : 'stopped' }
  }
  const chatSessionId =
    chatAssigneeSessionId(identity.handle) ??
    (isStructuredWorkerHandle(identity.handle) ? identity.orcaSessionId : null)
  const chat = chatSessionId ? readChatSummary(db, chatSessionId) : undefined
  const facts =
    chat && chat !== 'unreachable'
      ? chatFacts(chat)
      : chatSessionId
        ? observed
        : await terminalPromptFacts(runtime, observed, projection, identity.handle)
  return facts.state === 'idle' && failed ? { ...facts, state: 'error' } : facts
}

async function terminalPromptFacts(
  runtime: OrcaRuntimeService,
  observed: LiveFacts,
  projection: OrchestrationFleetWorker,
  handle: string | null
): Promise<LiveFacts> {
  const wait =
    handle && projection.liveness.verdict === 'live'
      ? await runtime.getTerminalInteractiveWait(handle)
      : undefined
  return wait ? { ...observed, state: 'blocked_on_prompt', prompt: wait.reason ?? null } : observed
}

export async function coordinatorFacts(
  runtime: OrcaRuntimeService,
  db: OrchestrationDb,
  run: RunRow,
  statusByPane: ReadonlyMap<string, FleetAgentStatusEvidence>
): Promise<LiveFacts> {
  const orcaSessionId = currentRunCoordinatorOrcaSessionId(run)
  return orcaSessionId
    ? chatCoordinatorFacts(db, orcaSessionId, statusByPane)
    : terminalCoordinatorFacts(runtime, run, statusByPane)
}

function chatCoordinatorFacts(
  db: OrchestrationDb,
  orcaSessionId: string,
  statusByPane: ReadonlyMap<string, FleetAgentStatusEvidence>
): LiveFacts {
  const chat = readChatSummary(db, orcaSessionId)
  if (chat === 'unreachable') {
    return { ...NO_FACTS, state: 'stopped' }
  }
  return chat
    ? chatFacts(chat)
    : statusFacts(statusByPane.get(chatPaneKey(orcaSessionId)), undefined)
}

async function terminalCoordinatorFacts(
  runtime: OrcaRuntimeService,
  run: RunRow,
  statusByPane: ReadonlyMap<string, FleetAgentStatusEvidence>
): Promise<LiveFacts> {
  const paneKey = run.coordinator_pane_key
  const handle = paneKey ? runtime.getTerminalHandleForPaneKey(paneKey) : null
  if (!paneKey || !handle) {
    return { ...NO_FACTS, state: run.coordinator_handle ? 'stopped' : 'unknown' }
  }
  return statusFacts(statusByPane.get(paneKey), await runtime.getTerminalInteractiveWait(handle))
}

function readChatSummary(
  db: OrchestrationDb,
  orcaSessionId: string
): AgentSessionStatusSummary | 'unreachable' | undefined {
  const host = getStructuredAgentSessionHost()
  if (!host) {
    return undefined
  }
  const target = structuredSessionMailTarget(orcaSessionId, db)
  return target ? host.readStatusSummary(target.sessionId) : 'unreachable'
}

function chatFacts(summary: AgentSessionStatusSummary): LiveFacts {
  const state = chatState(summary)
  const approval = summary.awaitsApproval
  const prompt =
    summary.awaitsBlockingQuestion?.text ??
    (approval ? [approval.tool, approval.input].filter(Boolean).join(' ') : null)
  return {
    agent: summary.agent,
    state,
    prompt: state === 'blocked_on_prompt' && prompt ? abbreviateOrchestrationText(prompt) : null,
    effectiveModel: summary.model ?? summary.reportedModel ?? null,
    effectiveEffort: summary.effort ?? null,
    lastActivityAt: isoTime(summary.updatedAt)
  }
}

function chatState(summary: AgentSessionStatusSummary): OrchestrationOverviewState {
  if (summary.status === 'attention') {
    return 'blocked_on_prompt'
  }
  if (summary.status === 'working') {
    return 'working'
  }
  return summary.turnOutcome === 'failure' ? 'error' : 'idle'
}

function statusFacts(
  evidence: FleetAgentStatusEvidence | undefined,
  wait: { reason?: string } | null | undefined
): LiveFacts {
  return {
    agent: evidence?.activity.agentType ?? null,
    state: wait ? 'blocked_on_prompt' : ACTIVITY_STATE[evidence?.activity.state ?? 'unknown'],
    prompt: wait?.reason ?? null,
    effectiveModel: evidence?.activity.model ?? null,
    effectiveEffort: null,
    lastActivityAt: isoTime(evidence?.clock.at)
  }
}

function isoTime(ms: number | null | undefined): string | null {
  return typeof ms === 'number' && Number.isFinite(ms) ? new Date(ms).toISOString() : null
}
