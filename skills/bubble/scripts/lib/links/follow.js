// Following a link: where a relative link path points, and the parent bubble a fork came from.
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as store from '../store.js';
/** The file a link path points to; link paths are relative to the linking track file. */
export const linked = (fromFile, rel) => path.resolve(path.dirname(fromFile), rel);
/** Closed parents are read-only. Recovery can still follow their links after an interrupted close. */
export function parentOf(childFile, child, { includeClosed = false } = {}) {
    if (!child.parent)
        return null;
    const file = linked(childFile, child.parent.track);
    if (!fs.existsSync(file))
        return null;
    const track = store.loadTrack(file);
    if (track.closed && !includeClosed)
        return null;
    const bubble = track.bubbles.find((b) => b.id === child.parent.bubble);
    return bubble ? { file, track, bubble } : null;
}
