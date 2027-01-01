// Errors when rewriting or dropping track guards.

import { CONFIRM_FORCE, numberedList } from './shared.js';

export const ErrorsGuard = {
  ERROR_GUARD_NOT_FOUND: (position: number, action: 'rewrite' | 'drop') => {
    const usage = action === 'rewrite' ? " — guard N <text> rewrites guard N; a new guard can't start with a number" : '';
    return `no guard ${position}${usage}`;
  },
  ERROR_GUARD_DROP_ALL_CONFIRM: (count: string, guards: readonly string[]) =>
    `dropping all ${count} — ${CONFIRM_FORCE}${numberedList(guards)}`,
} as const;
