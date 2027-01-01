// Errors when parsing bubble commands or checking their prerequisites.

export const ErrorsBubbles = {
  ERROR_GUARD_DROP_USAGE: 'usage: guard drop N | guard drop --all',
  ERROR_GUARD_TEXT_MISSING: (position: number | null) =>
    position === null
      ? 'guard needs text (guard N <text> rewrites guard N; guard drop N | --all drops)'
      : `guard ${position} needs text: guard ${position} <text> rewrites it (guard drop ${position} drops it)`,
  ERROR_GUARD_DROP_SYNTAX: 'guards drop with: guard drop N | guard drop --all',
  ERROR_COMMAND_UNKNOWN: (cmd: string) => `unknown command "${cmd}" — try: help`,
  ERROR_TO_UNSUPPORTED: '--to works only with add, insert, hint, boundary and move',
  ERROR_REMOVE_USAGE: 'usage: remove N | remove N:M',
  ERROR_MOVE_USAGE: 'usage: move N to M | move N:M to M | move N:M --to <track>',
  ERROR_GUARD_SHOW_USAGE: 'usage: guard show (it takes nothing else)',
  ERROR_OWN_USAGE: (owners: readonly string[]) => `usage: own [N | N:M] [${owners.join(' | ')}] | own [N | N:M] -`,
  ERROR_DONE_ON_DRAFT: (name: string) =>
    `track "${name}" is a draft — no work starts before the human approves it: approve`,
  ERROR_DONE_COMMIT_USAGE: 'usage: done --commit <file>... — name the accepted files',
  ERROR_COMMIT_OWNER_MISSING: 'Choose an owner before committing this bubble',
  ERROR_APPROVE_USAGE: 'usage: approve (it approves the current draft and takes nothing else)',
} as const;
