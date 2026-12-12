import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { requiredString } from './rpc-param-primitives'

export const ChatCloseParams = lazyZodSchema(() =>
  z.object({
    sessionId: requiredString('Missing chat session ID'),
    /** Stop a chat whose agent is working or starting. */
    force: z.boolean().optional()
  })
)
