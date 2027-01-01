// A draft is a track the human hasn't approved yet: the proposal, stored. approve turns it into a normal track.
import { isTrackHybrid } from '../model.js';
import { missingBoundaryWarning } from './boundary.js';
/** On a hybrid track, the bubbles the agent owns: approving the plan delegates them, so the human sees which ones. */
function describeDelegated(track) {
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
export function approve(track) {
    if (!track.draft)
        throw new Error('the current track is no draft — nothing to approve');
    if (!track.bubbles.length)
        throw new Error('the draft has no bubbles — add one before the human approves it');
    delete track.draft;
    const warning = missingBoundaryWarning(track, track.bubbles.map((_, index) => index + 1));
    return `approved — the draft is a track now: keep to its guards. Run verify once, then ask the human about every fog, and wait for another go before the first bubble${describeDelegated(track)}${warning && `\n${warning}`}`;
}
//# sourceMappingURL=draft.js.map