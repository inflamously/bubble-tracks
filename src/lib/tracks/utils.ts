// Track state checks shared by commands and fork completion.

import type {Track} from '../model.js';
import {closedError, type LoadedTrack} from './active-track.js';

export function isTrackClosed(track: Track) {
    return track.closed;
}

export function hasTrackBubblesDone(track: Track) {
    return track.bubbles.length > 0 && track.bubbles.every(bubble => bubble.state === 'done');
}

export function throwIfTrackClosed(track: LoadedTrack) {
    if (isTrackClosed(track.track)) {
        throw closedError(track.name);
    }
}
