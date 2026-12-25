// A draft is a track the human hasn't approved yet: the proposal, stored. approve turns it into a normal track.

import { isTrackHybrid, type Track } from '../model.js';
import { missingBoundaryWarning } from './boundary.js';

/** On a hybrid track, the bubbles the agent owns: approving the plan delegates them, so the human sees which ones. */
function describeDelegated(track: Track): string {
  if (!isTrackHybrid(track)) {
    return '';
  }
  const delegated = track.bubbles.flatMap((bubble, index) => (bubble.owner === 'agent' ? [`${index + 1} "${bubble.title}"`] : []));
  return `\nthe agent owns: ${delegated.join(', ') || 'no bubble'}`;
}

/** Turn the draft into a normal track. Only the human's go leads here; an empty draft is no plan yet. A planned bubble without a boundary only warns. */
export function approve(track: Track): string {
  if (!track.draft) throw new Error('the current track is no draft — nothing to approve');
  if (!track.bubbles.length) throw new Error('the draft has no bubbles — add one before the human approves it');
  delete track.draft;
  const warning = missingBoundaryWarning(track, track.bubbles.map((_, index) => index + 1));
  return `approved — the draft is a track now: keep to its guards. Run verify once, then ask the human about every fog, and wait for another go before the first bubble${describeDelegated(track)}${warning && `\n${warning}`}`;
}
