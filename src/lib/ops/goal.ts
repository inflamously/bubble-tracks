// What the track is for (its goal), set once by the plan step.

import { ErrorsGoal } from '../errors/goal.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
import type { Track } from '../model.js';

/**
 * Set the outcome every bubble serves. A different goal belongs on a new track.
 *
 * @param track Track to update in place.
 * @param text Nonempty goal. A goal cannot be cleared with `-`.
 * @param options Set `force` to reword an existing goal after confirmation.
 * @returns The new goal, including the previous wording when changed.
 */
export function setGoal(track: Track, text: string, { force = false }: { force?: boolean } = {}): string {
  if (!text) {
    MessageWriterService.throwError(ErrorsGoal.ERROR_GOAL_TEXT_MISSING);
  }
  const old = track.goal;
  if (text === '-') {
    MessageWriterService.throwError(ErrorsGoal.ERROR_GOAL_CLEAR);
  }
  if (old && !force) {
    MessageWriterService.throwError(ErrorsGoal.ERROR_GOAL_REWORD_CONFIRM(old));
  }
  track.goal = text;
  return old ? `goal "${old}" → "${text}"` : `goal: ${text}`;
}
