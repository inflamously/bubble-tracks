// Track state checks shared by commands and fork completion.

import type {Track} from '../model.js';
import {closedError, type LoadedTrack} from './active-track.js';

/** Return the closure record with its timestamp, or `undefined` for an open track. */
export function isTrackClosed(track: Track) {
    return track.closed;
}

/** True only for a nonempty track whose bubbles are all done. */
export function hasTrackBubblesDone(track: Track) {
    return track.bubbles.length > 0 && track.bubbles.every(bubble => bubble.state === 'done');
}

/** Reject edits to a closed track, including its loaded name in the error. */
export function throwIfTrackClosed(track: LoadedTrack) {
    if (isTrackClosed(track.track)) {
        throw closedError(track.name);
    }
}
