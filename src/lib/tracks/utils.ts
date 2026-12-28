import {Track} from "../model.js";
import {closedError, LoadedTrack} from "./active-track.js";

export function isTrackClosed(track: Track) {
    return track.closed
}

export function hasTrackBubblesDone(track: Track) {
    return track.bubbles.every(b => b.state === 'done')
}

export function throwIfTrackClosed(track: LoadedTrack) {
    if (isTrackClosed(track.track)) {
        throw closedError(track.name)
    }
}