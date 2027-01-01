// Track hint records and operations for reading legacy fields and assigning stable bubble IDs.

import type {Bubble, Track} from '../model.js';

/** One idea in the track's history. Keep its exact wording even when a correction follows. */
interface BasicHintEntry {
    /** Stable hint ID within the track. Corrections refer to this ID. */
    readonly id: number;
    /** Stable local bubble ID when the target is known, including on drafts. Omit for a track-wide idea. */
    readonly bubbleId?: number;
    /** Original wording of this idea, preserved when a later hint corrects it. */
    readonly hint: string;
}

type TrackHintEntry = {
    readonly type: 'human' | 'agent';
    /** Creation time in ISO 8601 UTC. Legacy notes have no known timestamp. */
    readonly createdAt: string;
    /** ID of the earlier hint this entry replaces. Only a human correction may replace human input. */
    readonly replacesHintId?: number;
}

type TrackHintEntryLegacy = {
    readonly type: 'legacy'; // migrated text has no known author, timestamp or correction link
    readonly createdAt?: never;
    readonly replacesHintId?: never;
}

/** A recorded idea. A later replacement marks the earlier entry deprecated without rewriting its text. */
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

/**
 * Normalize legacy fog and ownership fields in memory without saving the file.
 *
 * @param track Parsed track as stored on disk.
 * @returns A shallow track copy with a new bubble array. Unchanged bubbles can still be shared.
 */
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

/**
 * Fill gaps in local IDs while preserving every assigned ID.
 *
 * @param track Original track, left unchanged. Reserve IDs on linked bubbles before assigning missing ones.
 * @returns A shallow copy of the track and each bubble, with local IDs and the next free counter.
 */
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

/**
 * Reuse a bubble's stable ID or assign the next one from its track.
 *
 * @param track Owning track. Its ID counter advances only when an ID is assigned.
 * @param b Bubble to update in place. It may still be waiting for insertion.
 * @returns The existing or newly assigned track-local ID.
 */
export function ensureId(track: Track, b: Bubble): number {
    if (b.id === undefined) {
        b.id = track.nextId || nextBubbleId(track);
        track.nextId = b.id + 1;
    }
    return b.id;
}
