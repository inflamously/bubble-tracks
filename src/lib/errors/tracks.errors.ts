// Errors when creating, switching, linking, closing and deleting tracks.

import type { Ownership } from '../model.js';
import { CONFIRM_FORCE } from './shared.js';

export const ErrorsTracks = {
  ERROR_TRACK_NEAR_MISS: (name: string, near: readonly string[]) => {
    const list = near.map((n) => `"${n}"`).join(', ');
    return `no track "${name}" — did you mean ${list}? To resume: switch ${near[0]}. For a new track: create ${name}`;
  },
  ERROR_OWNERSHIP_CLOSED: (name: string, mode: Ownership) =>
    `track "${name}" is closed (read-only) — its ownership stays ${mode}`,
  ERROR_INIT_EXISTS: (file: string) => `track already exists: ${file} — use: switch <name> for another track`,
  ERROR_TRACK_EXISTS: (name: string) => `track "${name}" already exists — use: switch ${name}`,
  ERROR_NO_TRACKS: 'no tracks yet — start one with: switch <name>',
  ERROR_FILTER_CONFLICT: 'tracks takes --closed or --all, not both',
  ERROR_SOURCE_MISSING: (cmd: string) => `no current track to ${cmd} from — start one with: switch <name>`,
  ERROR_SOURCE_DRAFT: (name: string, cmd: string) =>
    `track "${name}" is a draft — ${cmd} from it once the human approved it: approve`,
  ERROR_FORK_TITLE_UNEXPECTED: 'fork takes no title — the fork is titled after its bubble and stays in sync (diverge takes one)',
  ERROR_CHILD_EXISTS: (name: string) => `track "${name}" already exists — pick another name`,
  ERROR_TRACK_MISSING: (name: string) => `no track "${name}"`,
  ERROR_CLOSE_DRAFT: (name: string) =>
    `track "${name}" is a draft — approve makes it a track, delete ${name} --force removes it`,
  ERROR_ALREADY_CLOSED: (name: string) => `track "${name}" is already closed`,
  ERROR_CLOSE_CONFIRM: (name: string, forks: readonly string[]) => {
    const also = forks.length ? ` (and its forks ${forks.join(', ')})` : '';
    return `closing "${name}"${also} is permanent (read-only, no reopen) — ${CONFIRM_FORCE}`;
  },
  ERROR_DELETE_CURRENT: (name: string) => `"${name}" is the current track — switch to another one first`,
  ERROR_DELETE_CONFIRM: (name: string) => `deleting "${name}" can't be undone — ${CONFIRM_FORCE}`,
} as const;
