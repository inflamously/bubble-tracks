// Errors when changing fog, its notes or its proposed title.

import type { Bubble } from '../model.js';
import { CONFIRM_FORCE, doneBubbles } from './shared.js';

export const ErrorsFog = {
  ERROR_FOG_DONE_CONFIRM: (finished: readonly Bubble[]) => `${doneBubbles(finished)} — ${CONFIRM_FORCE}`,
  ERROR_NEXT_VALUE_MISSING: 'next needs a value',
  ERROR_NEXT_REQUIRES_FOG: (title: string) => `"${title}" isn't fog — only fog waits for something; fog it first: fog N`,
  ERROR_PREDICTION_REQUIRES_FOG: (title: string) => `"${title}" isn't fog — only fog is predicted; fog it first: fog N`,
  ERROR_NOTE_REQUIRES_FOG: (title: string) => `"${title}" isn't fog — use hint for a note on it`,
  ERROR_FILL_REQUIRES_FOG: (title: string) => `"${title}" isn't fog — use rename to change its title`,
  ERROR_FILL_TITLE_MISSING: 'fill needs a title, or predict N <title> first',
} as const;
