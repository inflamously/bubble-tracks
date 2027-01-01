// Errors for fog values, the active bubble and one-based bubble addresses.

import type { Addr } from '../model.js';

export const ErrorsModel = {
  ERROR_FOG_TYPE_UNKNOWN: (type: string, types: readonly string[]) =>
    `unknown fog type "${type}" (use: ${types.join(', ')} — or kk, ku, uk, uu)`,
  ERROR_FOG_MARK_UNKNOWN: (word: string, marks: readonly string[]) =>
    `unknown fog mark "${word}" (use: ${marks.join(', ')})`,
  ERROR_NO_ACTIVE_BUBBLE: (hasBubbles: boolean) =>
    hasBubbles ? 'all bubbles are done — nothing active' : 'the track is empty — nothing active',
  ERROR_BUBBLE_ADDRESS_INVALID: (addr: Addr | null) => `bad bubble address "${addr}"`,
  ERROR_BUBBLE_NOT_FOUND: (addr: Addr | null) => `no bubble at "${addr}"`,
  ERROR_BUBBLE_RANGE_SYNTAX: (spec: Addr) => `bad bubble range "${spec}" (use N or N:M)`,
  ERROR_BUBBLE_RANGE_INVALID: (spec: Addr) => `bad bubble range "${spec}"`,
} as const;
