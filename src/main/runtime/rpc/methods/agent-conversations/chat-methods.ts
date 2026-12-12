import { defineLayoutWriteMethod } from '../../layout-write-method'
import { ChatCloseParams } from '../../../../../shared/rpc-contract/chat-params'
import type { ChatCloseResult } from '../../../../../shared/agent-conversations/agent-conversation-contracts'
import { closeChat } from '../../../agent-conversations/chat-close'

/** `orca chat …`: a chat by its Orca session ID. Phones close chats through `agentSession.close`. */
export const CHAT_METHODS = [
  defineLayoutWriteMethod({
    name: 'chat.close',
    permission: 'workspace',
    share: 'not-shared',
    params: ChatCloseParams,
    handler: (params, ctx): Promise<ChatCloseResult> => closeChat(ctx, params)
  })
]
