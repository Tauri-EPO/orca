import { afterEach, expect, it, vi } from 'vitest'
import { ORCA_AGENT_SESSION_ID_ENV } from '../../shared/agent-session/lifecycle/launch/agent-session-caller-env'
import { RuntimeClient } from '../runtime/client'
import { CHAT_HANDLERS } from './chat'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

it('never closes the chat it runs in: chat close without a --session value asks the host nothing', async () => {
  vi.stubEnv(ORCA_AGENT_SESSION_ID_ENV, '3f0c1d2e-4b5a-4c6d-8e7f-90a1b2c3d4e5')
  const client = new RuntimeClient('/tmp/orca-unused', 1_000, null, null)
  const call = vi.spyOn(client, 'call')

  for (const flags of [
    new Map<string, string | boolean>(),
    new Map<string, string | boolean>([['force', true]]),
    new Map<string, string | boolean>([['session', '   ']])
  ]) {
    await expect(
      CHAT_HANDLERS['chat close']!({ flags, client, cwd: '/', json: true })
    ).rejects.toMatchObject({ code: 'invalid_argument' })
  }
  expect(call).not.toHaveBeenCalled()
})
