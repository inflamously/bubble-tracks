// Errors when setting or rewording a track goal.

import { CONFIRM_FORCE } from './shared.js';

export const ErrorsGoal = {
  ERROR_GOAL_TEXT_MISSING: 'goal needs text',
  ERROR_GOAL_CLEAR: "a goal is set once and can't be cleared — a new goal is a new track: diverge <name>",
  ERROR_GOAL_REWORD_CONFIRM: (old: string) =>
    `track already has a goal: "${old}" — a new goal is a new track: diverge <name>. To reword it, ${CONFIRM_FORCE}`,
} as const;
