// Track hint records and operations for reading legacy fields and assigning stable bubble IDs.

import type {Bubble, Track} from '../model.js';

/** One idea in the track's history. Keep its exact wording even when a correction follows. */
interface BasicHintEntry {
    readonly id: number; // stable within this track
    readonly bubbleId?: number; // stable bubble ID when known, including on drafts
    readonly hint: string;
}

type TrackHintEntry = {
    readonly type: 'human' | 'agent';
    readonly createdAt: string; // ISO 8601 UTC
    readonly replacesHintId?: number; // earlier hint in this track
}

type TrackHintEntryLegacy = {
    readonly type: 'legacy'; // migrated text has no known author, timestamp or correction link
    readonly createdAt?: never;
    readonly replacesHintId?: never;
}

/** Derive valid/deprecated from replacement links. Only a human can replace a human hint. */
export type TrackHint = BasicHintEntry & (
    | TrackHintEntry
    | TrackHintEntryLegacy
);

/** An old file calls a bubble's fogtype `type`: move it over, in the same place, so the rest of the code reads one name. */
function readOldFogtype(bubble: Bubble): Bubble {
    if (!('type' in bubble)) return bubble;
    const fields = Object.entries(bubble).filter(([field]) => field !== 'fogtype');
    return Object.fromEntries(fields.map(([field, value]) => [field === 'type' ? 'fogtype' : field, value])) as unknown as Bubble;
}

/** An old file names an owner only on the human's bubbles of a hybrid track. Without one, a user track's bubble is the human's and any other is the agent's. */
function readOldOwner(track: Track, bubble: Bubble): Bubble {
    if (bubble.owner !== undefined) return bubble;
    if (bubble.state === 'fog') return {...bubble, owner: null};
    return {...bubble, owner: track.ownership === 'user' ? 'user' : 'agent'};
}

/** Bring a track from an old file up to the fields the code reads. The file itself changes only when the track is saved. */
export function readOldFields(track: Track): Track {
    const bubbles = track.bubbles.map((bubble) => {
        if (!bubble || typeof bubble !== 'object') {
            return bubble;
        }

        return readOldOwner(track, readOldFogtype(bubble));
    });
    return {...track, bubbles};
}

/** Older tracks may have IDs only on linked bubbles. Reserve those before filling any gaps. */
function nextBubbleId(track: Readonly<Track>): number {
    let nextId = track.nextId || 1;
    for (const bubble of track.bubbles) {
        if (bubble.id !== undefined && bubble.id >= nextId) {
            nextId = bubble.id + 1;
        }
    }

    return nextId;
}

/** Return a copy with missing IDs assigned above all existing IDs. */
export function withBubbleIds(track: Readonly<Track>) {
    let nextId = nextBubbleId(track);
    const bubbles = track.bubbles.map(bubble => {
        if (bubble.id !== undefined) {
            return {...bubble, id: bubble.id};
        }

        const id = nextId;
        nextId += 1;
        return {...bubble, id};
    });

    return {...track, bubbles, nextId};
}

/** A bubble's stable id from the track's counter. Positions shift on move/insert/remove; ids don't. */
export function ensureId(track: Track, b: Bubble): number {
    if (b.id === undefined) {
        b.id = track.nextId || nextBubbleId(track);
        track.nextId = b.id + 1;
    }
    return b.id;
}
