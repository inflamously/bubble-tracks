// Reading links for display and for close: a link's label, and every fork under a track.
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as store from '../store.js';
import { linked } from './follow.js';
/** `#<position> "<title>"` of the bubble a link points to, as it is now; just the stored title once the track or bubble is gone. */
export function linkLabel(fromFile, link) {
    try {
        const track = store.loadTrack(linked(fromFile, link.track));
        for (const [i, bubble] of track.bubbles.entries()) {
            if (bubble.id === link.bubble)
                return `#${i + 1} "${bubble.title}"`;
        }
    }
    catch {
        /* missing or unreadable: fall back to the title */
    }
    return `"${link.title}"`;
}
/** Every fork under `track`, forks of forks too, top down (a fork comes before its own forks). Side tracks aren't forks. */
export function forkTree(file, track, seen = new Set([path.resolve(file)])) {
    const out = [];
    for (const b of track.bubbles) {
        if (!b.fork)
            continue;
        const childFile = linked(file, b.fork);
        if (seen.has(childFile))
            continue;
        seen.add(childFile);
        if (!fs.existsSync(childFile)) {
            out.push({ file: childFile, track: null, problem: 'missing, skipped' });
            continue;
        }
        try {
            const child = store.loadTrack(childFile);
            out.push({ file: childFile, track: child });
            out.push(...forkTree(childFile, child, seen));
        }
        catch (err) {
            out.push({ file: childFile, track: null, problem: `unreadable, skipped (${err.message})` });
        }
    }
    return out;
}
