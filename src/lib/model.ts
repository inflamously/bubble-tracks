// The bubble model: fog types and marks, ownership, which bubble is active, and how addresses resolve to bubbles.

import type { ExtensionNamespaces } from './extensions/extensions.types.js';

export const TYPES = ['known-known', 'known-unknown', 'unknown-known', 'unknown-unknown'] as const;
export type FogType = (typeof TYPES)[number];
const TYPE_ALIASES: Record<string, FogType> = { kk: 'known-known', ku: 'known-unknown', uk: 'unknown-known', uu: 'unknown-unknown' };

/** What a fog waits for: the agent predicts the bubble, or the agent researches it. The human's other two replies store no mark. */
export const MARKS = ['predict', 'research'] as const;
export type FogMark = (typeof MARKS)[number];
/** The old fog types, read as marks: the two "known" levels were the human's own replies, so they leave no mark. */
const MARK_OF_TYPE: Record<FogType, FogMark | undefined> = {
  'known-known': undefined,
  'known-unknown': undefined,
  'unknown-known': 'predict',
  'unknown-unknown': 'research',
};

/** Who does the bubbles' work on a track: the agent, the human on the bubbles they pick, or the human on all of them. */
export const OWNERSHIPS = ['agent', 'hybrid', 'user'] as const;
export type Ownership = (typeof OWNERSHIPS)[number];

/** A bubble address as the CLI passes it: "3", "2:4", or undefined for the active bubble. */
export type Addr = string | number | undefined;

export type BubbleState = 'todo' | 'active' | 'fog' | 'done';

/** Who does a bubble's work: the human, the agent, or both as a pair that the human drives. null = nobody has chosen yet. */
export type BubbleOwnership = 'user' | 'agent' | 'user+agent' | null;

/** The owner a planned bubble starts with. On a user or agent track every bubble has this one; on a hybrid track the human chooses. */
const OWNER_OF_MODE: Record<Ownership, BubbleOwnership> = { user: 'user', hybrid: null, agent: 'agent' };

export interface Bubble {
  title: string;
  state: BubbleState;
  id?: number;
  fogtype?: FogType; // the old fog classification, called type in old files (see readOldFields): still read (see markOf), no longer written
  mark?: FogMark; // what the fog waits for: predict or research
  prediction?: string; // the agent's proposed title for this fog, stored by predict N <title> until the human fills or rewrites it
  hints?: string[]; // the human's notes on it, three at most
  boundary?: string; // the places its work may touch
  owner: BubbleOwnership; // who does its work; only a hybrid track lets the human change it
  why?: string; // why it is fog: what is unclear (not what it is); set while fog, kept after fill
  answer?: string; // the human's own words on it while it stays fog; kept after fill
  findings?: string[]; // what research found for it: guides or tips, each with its source
  fork?: string; // child track this bubble waits for
  sides?: string[]; // side tracks that diverged from it
}

/** A link from a child track back to the bubble it came from. */
export interface Link {
  track: string;
  bubble: number;
  title: string;
}

export interface Track {
  title?: string;
  goal?: string; // the one end result every bubble serves
  guards?: string[]; // what not to do on the way: soft rules read before acting
  ownership?: Exclude<Ownership, 'agent'>; // who does the bubbles' work; agent is the default and isn't stored
  draft?: true; // a proposal the human hasn't approved yet: nothing on it is active, and no work starts
  extensions?: ExtensionNamespaces;
  bubbles: Bubble[];
  nextId?: number;
  handoff?: { note: string; at: string };
  parent?: Link; // forked from this bubble
  origin?: Link; // diverged from this bubble
  closed?: { at: string }; // finished and archived: read-only for good
}

/** Expand kk/ku/uk/uu shorthands; undefined stays undefined. */
export function normalizeType(type: string | undefined): string | undefined {
  return type === undefined ? undefined : TYPE_ALIASES[type] || type;
}

export function checkType(type: string | undefined): asserts type is FogType | undefined {
  if (type !== undefined && !(TYPES as readonly string[]).includes(type)) {
    throw new Error(`unknown fog type "${type}" (use: ${TYPES.join(', ')} — or kk, ku, uk, uu)`);
  }
}

/** Read a word as a mark: predict or research, or an old type (uk is predict, uu is research, kk and ku are no mark). */
export function normalizeMark(word: string | undefined): FogMark | undefined {
  if (word === undefined) return undefined;
  if ((MARKS as readonly string[]).includes(word)) return word as FogMark;
  const type = TYPE_ALIASES[word] || word;
  if (!(TYPES as readonly string[]).includes(type)) throw new Error(`unknown fog mark "${word}" (use: ${MARKS.join(', ')})`);
  return MARK_OF_TYPE[type as FogType];
}

/** An old file calls a bubble's fogtype `type`: move it over, in the same place, so the rest of the code reads one name. */
function readOldFogtype(bubble: Bubble): Bubble {
  if (!('type' in bubble)) return bubble;
  const fields = Object.entries(bubble).filter(([field]) => field !== 'fogtype');
  return Object.fromEntries(fields.map(([field, value]) => [field === 'type' ? 'fogtype' : field, value])) as unknown as Bubble;
}

/** An old file names an owner only on the human's bubbles of a hybrid track. Without one, a user track's bubble is the human's and any other is the agent's. */
function readOldOwner(track: Track, bubble: Bubble): Bubble {
  if (bubble.owner !== undefined) return bubble;
  if (bubble.state === 'fog') return { ...bubble, owner: null };
  return { ...bubble, owner: track.ownership === 'user' ? 'user' : 'agent' };
}

/** Bring a track from an old file up to the fields the code reads. The file itself changes only when the track is saved. */
export function readOldFields(track: Track): Track {
  const bubbles = track.bubbles.map((bubble) => {
    if (!bubble || typeof bubble !== 'object') {
      return bubble;
    }

    return readOldOwner(track, readOldFogtype(bubble));
  });
  return { ...track, bubbles };
}

/** What a fog waits for: its mark, or the mark an old file's fogtype stands for. */
export function markOf(bubble: Bubble): FogMark | undefined {
  return bubble.mark || (bubble.fogtype && MARK_OF_TYPE[bubble.fogtype]);
}

/** The track's ownership mode; a track that stores none is the agent's. */
export function ownershipOf(track: Track): Ownership {
  return track.ownership || 'agent';
}

/** On a hybrid track the human leads: no result counts before they accept it, whoever owns the bubble. */
export function isTrackHybrid(track: Track): boolean {
  return track.ownership === 'hybrid';
}

/** The owner a bubble gets on this track when nobody has picked one; null on a hybrid track, where the human still has to. */
export function startingOwner(track: Track): BubbleOwnership {
  return OWNER_OF_MODE[ownershipOf(track)];
}

/** True when the human does this bubble's work alone, so the agent's edits wait: every bubble on a user track, the ones they took on a hybrid track. */
export function bubbleAssignedToHuman(track: Track, bubble: Bubble): boolean {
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
export function isPairBubble(track: Track, bubble: Bubble): boolean {
  return isTrackHybrid(track) && bubble.owner === 'user+agent';
}

/** True when the human still has to choose who does this planned bubble. A fog is planned first, so it waits for that instead. */
export function waitsForOwner(track: Track, bubble: Bubble): boolean {
  const planned = bubble.state !== 'fog' && bubble.state !== 'done';
  return isTrackHybrid(track) && planned && bubble.owner === null;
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
      return { ...bubble, id: bubble.id };
    }

    const id = nextId;
    nextId += 1;
    return { ...bubble, id };
  });

  return { ...track, bubbles, nextId };
}

/** A bubble's stable id from the track's counter. Positions shift on move/insert/remove; ids don't. */
export function ensureId(track: Track, b: Bubble): number {
  if (b.id === undefined) {
    b.id = track.nextId || nextBubbleId(track);
    track.nextId = b.id + 1;
  }
  return b.id;
}

/** Index of the active bubble: the first one that isn't done. -1 = everything done. */
export function activeIndex(track: Track): number {
  return (track.bubbles || []).findIndex((b) => b.state !== 'done');
}

/** The active bubble, or null when all done. */
export function activeBubble(track: Track): Bubble | null {
  const i = activeIndex(track);
  return i === -1 ? null : track.bubbles[i];
}

/** Resolve an address to a bubble index: "3" -> 3rd bubble; undefined -> the active bubble. */
export function resolve(track: Track, addr?: string | number | null): number {
  if (addr === undefined || addr === null || addr === '') {
    const i = activeIndex(track);
    if (!(track.bubbles || []).length) throw new Error('the track is empty — nothing active');
    if (i === -1) throw new Error('all bubbles are done — nothing active');
    return i;
  }
  const n = Number(addr);
  if (!Number.isInteger(n) || n < 1) throw new Error(`bad bubble address "${addr}"`);
  if (!track.bubbles[n - 1]) throw new Error(`no bubble at "${addr}"`);
  return n - 1;
}

/** Resolve "N" or "N:M" (inclusive, 1-based) to zero-based [from, to]. */
export function resolveRange(track: Track, spec: string | number | undefined): [number, number] {
  const m = /^(\d+)(?::(\d+))?$/.exec(String(spec || ''));
  if (!m) throw new Error(`bad bubble range "${spec}" (use N or N:M)`);
  const from = Number(m[1]);
  const to = m[2] === undefined ? from : Number(m[2]);
  if (from < 1 || to < from) throw new Error(`bad bubble range "${spec}"`);
  if (!track.bubbles[to - 1]) throw new Error(`no bubble at "${to}"`);
  return [from - 1, to - 1];
}
