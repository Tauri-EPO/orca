import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const CHAT_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['chat', 'rename'],
    summary: 'Rename a chat tab',
    usage: 'orca chat rename [--session <id>] --name <text> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'session', 'name'],
    notes: [
      '--session takes the chat session id `orca agent launch` prints. Run inside a chat, it defaults to that chat; with --environment it is required.',
      'The name shows in the tab, the sidebar, Session History and on paired phones, the same as renaming the tab by hand.'
    ],
    examples: [
      'orca chat rename --name "Migrate auth to OAuth"',
      'orca chat rename --session <sessionId> --name "Release notes" --json'
    ]
  },
  {
    path: ['chat', 'close'],
    summary: 'Close a chat tab and stop its agent, keeping its history',
    usage: 'orca chat close --session <id> [--force] [--json]',
    destructive: true,
    allowedFlags: [...GLOBAL_FLAGS, 'session', 'force'],
    notes: [
      '--session is required, also inside a chat: it never defaults to the chat this runs in. It takes the Orca session ID `orca agent list` prints, with or without `orca_session_id:`; after a /clear, the chat it continues in closes.',
      'The history stays: `orca agent read` and Session History still show it. A chat that is already closed answers `alreadyClosed: true`.',
      'A chat whose agent is working or starting is refused (`chat_working`); --force stops it and closes it.',
      "A bot's Home Chat never closes (`chat_is_bot_home`); its other chats close for good, so `orca bot chats` lists them only with --all.",
      'A terminal agent is refused (`chat_is_terminal`): close its terminal with `orca terminal close`.'
    ],
    examples: [
      'orca chat close --session <sessionId> --json',
      'orca chat close --session orca_session_id:<sessionId> --force'
    ]
  }
]
