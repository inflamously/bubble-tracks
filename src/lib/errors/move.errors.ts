// Errors when moving bubbles within or between tracks.

import type { Bubble } from '../model.js';
import { ERROR_POSITION_INVALID } from './shared.js';

export const ErrorsMove = {
  ERROR_POSITION_INVALID,
  ERROR_MOVE_LINKED: (linked: readonly Bubble[]) => {
    const titles = linked.map(bubble => `"${bubble.title}"`).join(', ');
    const verb = linked.length === 1 ? 'has' : 'have';
    return `${titles} ${verb} a fork or side track linked to this track — it stays here`;
  },
} as const;
