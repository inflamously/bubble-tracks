// Pop the active bubble.
import { ErrorsDone } from '../errors/done.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
import { activeBubble } from '../model.js';
/**
 * Mark the first unfinished bubble done in memory. The caller handles fork checks and track closure.
 *
 * @param track Track to update in place after acceptance.
 * @returns A message naming the completed bubble.
 * @throws If the track is empty, already finished, or blocked by fog.
 */
export function done(track) {
    if (!track.bubbles?.length) {
        MessageWriterService.throwError(ErrorsDone.ERROR_TRACK_EMPTY);
    }
    const b = activeBubble(track);
    if (!b) {
        MessageWriterService.throwError(ErrorsDone.ERROR_ALL_BUBBLES_DONE);
    }
    if (b.state === 'fog') {
        MessageWriterService.throwError(ErrorsDone.ERROR_BUBBLE_FOG(b.title));
    }
    b.state = 'done';
    return `popped "${b.title}"`;
}
