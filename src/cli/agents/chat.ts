import type { CommandHandler } from '../dispatch/dispatch'
import { getPresentStringFlag, getRequiredStringFlag } from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { normalizeAgentReference } from '../tab-reference/copied-tab-reference'
import { readInjectedAgentSessionId } from '../../shared/agent-session/lifecycle/launch/agent-session-caller-env'
import type { ChatCloseResult } from '../../shared/agent-conversations/agent-conversation-contracts'

type ChatRenameResult = { name: string | null; applied: boolean }

export const CHAT_HANDLERS: Record<string, CommandHandler> = {
  'chat rename': async ({ flags, client, json }) => {
    const name = getRequiredStringFlag(flags, 'name')
    // An empty --session must not fall back to this chat; the injected id is local-only.
    const sessionId =
      getPresentStringFlag(flags, 'session') ??
      (client.isRemote ? undefined : readInjectedAgentSessionId())
    if (!sessionId) {
      throw new RuntimeClientError(
        'invalid_argument',
        client.isRemote
          ? 'Missing required --session: on a paired host, name the chat by its session id.'
          : 'Missing required --session: this is not running inside a chat, so name the chat by its session id.'
      )
    }
    const result = await client
      .call<ChatRenameResult>('agentSession.rename', { sessionId, name })
      .catch((error: unknown) => {
        throw explainRenameRefusal(error, sessionId)
      })
    if (!result.result.applied) {
      throw new RuntimeClientError('invalid_argument', 'Not renamed: the name has no visible text.')
    }
    printResult(result, json, (value) => `Renamed chat to "${value.name}".`)
  },
  'chat close': async ({ flags, client, json }) => {
    // Never this chat by default: an agent must name the chat it closes.
    const session = getPresentStringFlag(flags, 'session')?.trim()
    if (!session) {
      throw new RuntimeClientError(
        'invalid_argument',
        'Missing required --session: name the chat to close by its session id (`orca agent list` prints them). It never defaults to the chat this runs in.'
      )
    }
    const result = await client
      .call<ChatCloseResult>('chat.close', {
        sessionId: normalizeAgentReference(session),
        ...(flags.get('force') === true ? { force: true } : {})
      })
      .catch((error: unknown) => {
        throw explainCloseRefusal(error)
      })
    printResult(result, json, (value) =>
      value.alreadyClosed
        ? `Chat ${value.orcaSessionId} is already closed.`
        : `Closed chat ${value.orcaSessionId} (history preserved).`
    )
  }
}

// The host answers with bare wire codes; say what they mean for this command.
function explainRenameRefusal(error: unknown, sessionId: string): unknown {
  if (!(error instanceof RuntimeClientError)) {
    return error
  }
  if (error.message === 'agent_session_identity_required') {
    return new RuntimeClientError(
      'agent_session_identity_required',
      `No chat with session id ${sessionId} on this host.`
    )
  }
  if (
    error.message === 'structured_agent_session_unsupported' ||
    error.code === 'method_not_found'
  ) {
    return new RuntimeClientError(
      'incompatible_runtime',
      'This Orca host cannot rename chats from the CLI. Update Orca on that host, or check that it has chats turned on.'
    )
  }
  return error
}

function explainCloseRefusal(error: unknown): unknown {
  if (!(error instanceof RuntimeClientError)) {
    return error
  }
  if (error.code === 'method_not_found') {
    return new RuntimeClientError(
      'incompatible_runtime',
      'This Orca host cannot close chats from the CLI. Update Orca on that host to use `orca chat close`.'
    )
  }
  if (error.message === 'structured_agent_session_unsupported') {
    return new RuntimeClientError(
      'incompatible_runtime',
      'This Orca host has chats turned off, so it has no chat to close.'
    )
  }
  return error
}
