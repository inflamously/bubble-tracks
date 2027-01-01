// Errors when a fork or side track still holds a bubble.

import type { Bubble } from '../model.js';

export const ErrorsLinks = {
  ERROR_FORK_MISSING: (title: string, fork: string) =>
    `"${title}" waits for its fork ${fork}, which is missing — re-run with --force to pop it anyway`,
  ERROR_FORK_UNFINISHED: (title: string, fork: string) =>
    `"${title}" waits for its fork ${fork} — finish that track first (switch to it)`,
  ERROR_LINKS_OPEN: (held: readonly { b: Bubble; open: string[] }[], sides: boolean) => {
    const what = sides ? 'fork or side track' : 'fork';
    const details = held.map(({ b, open }) => `"${b.title}" has an open ${what}: ${open.join(', ')}`).join('; ');
    return details + ' — close or delete it first';
  },
} as const;
