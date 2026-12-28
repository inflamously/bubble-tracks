// Track state checks shared by commands and fork completion.
import { closedError } from './active-track.js';
export function isTrackClosed(track) {
    return track.closed;
}
export function hasTrackBubblesDone(track) {
    return track.bubbles.length > 0 && track.bubbles.every(bubble => bubble.state === 'done');
}
export function throwIfTrackClosed(track) {
    if (isTrackClosed(track.track)) {
        throw closedError(track.name);
    }
}
