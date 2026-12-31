// Track hint records and operations for reading legacy fields and assigning stable bubble IDs.
/** An old file calls a bubble's fogtype `type`: move it over, in the same place, so the rest of the code reads one name. */
function readOldFogtype(bubble) {
    if (!('type' in bubble))
        return bubble;
    const fields = Object.entries(bubble).filter(([field]) => field !== 'fogtype');
    return Object.fromEntries(fields.map(([field, value]) => [field === 'type' ? 'fogtype' : field, value]));
}
/** An old file names an owner only on the human's bubbles of a hybrid track. Without one, a user track's bubble is the human's and any other is the agent's. */
function readOldOwner(track, bubble) {
    if (bubble.owner !== undefined)
        return bubble;
    if (bubble.state === 'fog')
        return { ...bubble, owner: null };
    return { ...bubble, owner: track.ownership === 'user' ? 'user' : 'agent' };
}
/** Bring a track from an old file up to the fields the code reads. The file itself changes only when the track is saved. */
export function readOldFields(track) {
    const bubbles = track.bubbles.map((bubble) => {
        if (!bubble || typeof bubble !== 'object') {
            return bubble;
        }
        return readOldOwner(track, readOldFogtype(bubble));
    });
    return { ...track, bubbles };
}
/** Older tracks may have IDs only on linked bubbles. Reserve those before filling any gaps. */
function nextBubbleId(track) {
    let nextId = track.nextId || 1;
    for (const bubble of track.bubbles) {
        if (bubble.id !== undefined && bubble.id >= nextId) {
            nextId = bubble.id + 1;
        }
    }
    return nextId;
}
/** Return a copy with missing IDs assigned above all existing IDs. */
export function withBubbleIds(track) {
    let nextId = nextBubbleId(track);
    const bubbles = track.bubbles.map(bubble => {
        if (bubble.id !== undefined) {
            return { ...bubble, id: bubble.id };
        }
        const id = nextId;
        nextId += 1;
        return { ...bubble, id };
    });
    return { ...track, bubbles, nextId };
}
/** A bubble's stable id from the track's counter. Positions shift on move/insert/remove; ids don't. */
export function ensureId(track, b) {
    if (b.id === undefined) {
        b.id = track.nextId || nextBubbleId(track);
        track.nextId = b.id + 1;
    }
    return b.id;
}
