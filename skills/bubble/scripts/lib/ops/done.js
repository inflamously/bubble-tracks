// Pop the active bubble.
import { activeBubble } from '../model.js';
/** Mark the active bubble done. */
export function done(track) {
    if (!track.bubbles?.length)
        throw new Error('the track is empty — add a bubble first');
    const b = activeBubble(track);
    if (!b)
        throw new Error('all bubbles are already done');
    if (b.state === 'fog')
        throw new Error(`"${b.title}" is fog — plan it with the human first`);
    b.state = 'done';
    return `popped "${b.title}"`;
}
