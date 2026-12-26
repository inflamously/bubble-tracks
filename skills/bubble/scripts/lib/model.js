// The bubble model: fog types and marks, ownership, which bubble is active, and how addresses resolve to bubbles.
export const TYPES = ['known-known', 'known-unknown', 'unknown-known', 'unknown-unknown'];
const TYPE_ALIASES = { kk: 'known-known', ku: 'known-unknown', uk: 'unknown-known', uu: 'unknown-unknown' };
/** What a fog waits for: the agent predicts the bubble, or the agent researches it. The human's other two replies store no mark. */
export const MARKS = ['predict', 'research'];
/** The old fog types, read as marks: the two "known" levels were the human's own replies, so they leave no mark. */
const MARK_OF_TYPE = {
    'known-known': undefined,
    'known-unknown': undefined,
    'unknown-known': 'predict',
    'unknown-unknown': 'research',
};
/** Who does the bubbles' work on a track: the agent, the human on the bubbles they pick, or the human on all of them. */
export const OWNERSHIPS = ['agent', 'hybrid', 'user'];
/** The owner a planned bubble starts with. On a user or agent track every bubble has this one; on a hybrid track the human chooses. */
const OWNER_OF_MODE = { user: 'user', hybrid: null, agent: 'agent' };
/** Expand kk/ku/uk/uu shorthands; undefined stays undefined. */
export function normalizeType(type) {
    return type === undefined ? undefined : TYPE_ALIASES[type] || type;
}
export function checkType(type) {
    if (type !== undefined && !TYPES.includes(type)) {
        throw new Error(`unknown fog type "${type}" (use: ${TYPES.join(', ')} — or kk, ku, uk, uu)`);
    }
}
/** Read a word as a mark: predict or research, or an old type (uk is predict, uu is research, kk and ku are no mark). */
export function normalizeMark(word) {
    if (word === undefined)
        return undefined;
    if (MARKS.includes(word))
        return word;
    const type = TYPE_ALIASES[word] || word;
    if (!TYPES.includes(type))
        throw new Error(`unknown fog mark "${word}" (use: ${MARKS.join(', ')})`);
    return MARK_OF_TYPE[type];
}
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
/** What a fog waits for: its mark, or the mark an old file's fogtype stands for. */
export function markOf(bubble) {
    return bubble.mark || (bubble.fogtype && MARK_OF_TYPE[bubble.fogtype]);
}
/** The track's ownership mode; a track that stores none is the agent's. */
export function ownershipOf(track) {
    return track.ownership || 'agent';
}
/** On a hybrid track the human leads: no result counts before they accept it, whoever owns the bubble. */
export function isTrackHybrid(track) {
    return track.ownership === 'hybrid';
}
/** The owner a bubble gets on this track when nobody has picked one; null on a hybrid track, where the human still has to. */
export function startingOwner(track) {
    return OWNER_OF_MODE[ownershipOf(track)];
}
/** True when the human does this bubble's work alone, so the agent's edits wait: every bubble on a user track, the ones they took on a hybrid track. */
export function bubbleAssignedToHuman(track, bubble) {
    switch (ownershipOf(track)) {
        case 'user':
            return true;
        case 'hybrid':
            return bubble.owner === 'user';
        case 'agent':
            return false;
    }
}
/** True when the human and the agent do this bubble as a pair. The human drives; nothing here enforces that. */
export function isPairBubble(track, bubble) {
    return isTrackHybrid(track) && bubble.owner === 'user+agent';
}
/** True when the human still has to choose who does this planned bubble. A fog is planned first, so it waits for that instead. */
export function waitsForOwner(track, bubble) {
    const planned = bubble.state !== 'fog' && bubble.state !== 'done';
    return isTrackHybrid(track) && planned && bubble.owner === null;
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
/** Index of the active bubble: the first one that isn't done. -1 = everything done. */
export function activeIndex(track) {
    return (track.bubbles || []).findIndex((b) => b.state !== 'done');
}
/** The active bubble, or null when all done. */
export function activeBubble(track) {
    const i = activeIndex(track);
    return i === -1 ? null : track.bubbles[i];
}
/** Resolve an address to a bubble index: "3" -> 3rd bubble; undefined -> the active bubble. */
export function resolve(track, addr) {
    if (addr === undefined || addr === null || addr === '') {
        const i = activeIndex(track);
        if (!(track.bubbles || []).length)
            throw new Error('the track is empty — nothing active');
        if (i === -1)
            throw new Error('all bubbles are done — nothing active');
        return i;
    }
    const n = Number(addr);
    if (!Number.isInteger(n) || n < 1)
        throw new Error(`bad bubble address "${addr}"`);
    if (!track.bubbles[n - 1])
        throw new Error(`no bubble at "${addr}"`);
    return n - 1;
}
/** Resolve "N" or "N:M" (inclusive, 1-based) to zero-based [from, to]. */
export function resolveRange(track, spec) {
    const m = /^(\d+)(?::(\d+))?$/.exec(String(spec || ''));
    if (!m)
        throw new Error(`bad bubble range "${spec}" (use N or N:M)`);
    const from = Number(m[1]);
    const to = m[2] === undefined ? from : Number(m[2]);
    if (from < 1 || to < from)
        throw new Error(`bad bubble range "${spec}"`);
    if (!track.bubbles[to - 1])
        throw new Error(`no bubble at "${to}"`);
    return [from - 1, to - 1];
}
