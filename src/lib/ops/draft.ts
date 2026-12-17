// A draft is a track the human hasn't approved yet: the proposal, stored. approve turns it into a normal track.

import type { Track } from '../model.js';
import { missingBoundaryWarning } from './boundary.js';

/** Turn the draft into a normal track. Only the human's go leads here; an empty draft is no plan yet. A planned bubble without a boundary only warns. */
export function approve(track: Track): string {
  if (!track.draft) throw new Error('the current track is no draft — nothing to approve');
  if (!track.bubbles.length) throw new Error('the draft has no bubbles — add one before the human approves it');
  delete track.draft;
  const warning = missingBoundaryWarning(track, track.bubbles.map((_, index) => index + 1));
  return `approved — the draft is a track now: keep to its guards. Run verify once, then ask the human about every fog, and wait for another go before the first bubble${warning && `\n${warning}`}`;
}
