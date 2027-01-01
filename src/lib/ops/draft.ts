// A draft is a track the human hasn't approved yet: the proposal, stored. approve turns it into a normal track.

import { ErrorsDraft } from '../errors/draft.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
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

/**
 * Activate a draft after human approval by removing its draft flag.
 *
 * @param track Nonempty draft to update in place.
 * @returns The approval message, including Hybrid delegations and any missing-boundary warning.
 * @throws If the track has no bubbles or is already approved.
 */
export function approve(track: Track): string {
  if (!track.draft) {
    MessageWriterService.throwError(ErrorsDraft.ERROR_NOT_DRAFT);
  }
  if (!track.bubbles.length) {
    MessageWriterService.throwError(ErrorsDraft.ERROR_DRAFT_EMPTY);
  }
  delete track.draft;
  const warning = missingBoundaryWarning(track, track.bubbles.map((_, index) => index + 1));
  return `approved — the draft is a track now: keep to its guards. Run verify once, then ask the human about every fog, and wait for another go before the first bubble${describeDelegated(track)}${warning && `\n${warning}`}`;
}
