// The bubble model: fog types and marks, ownership, which bubble is active, and how addresses resolve to bubbles.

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

/** The human-led agreement from SKILL.md. Every reader compares the exact text, so the guard op saves exactly this. */
export const HUMAN_LED_GUARD = 'Do not implement unless I delegate the bubble. Do not close my work after review until I accept it.';

/** A bubble address as the CLI passes it: "3", "2:4", or undefined for the active bubble. */
export type Addr = string | number | undefined;

export type BubbleState = 'todo' | 'active' | 'fog' | 'done';

export interface Bubble {
  title: string;
  state: BubbleState;
  id?: number;
  fogtype?: FogType; // the old fog classification, called type in old files (see readOldFields): still read (see markOf), no longer written
  mark?: FogMark; // what the fog waits for: predict or research
  prediction?: string; // the agent's proposed title for this fog, stored by predict N <title> until the human fills or rewrites it
  hints?: string[]; // the human's notes on it, three at most
  boundary?: string; // the places its work may touch
  owner?: 'user'; // the human does this bubble's work; set only on a hybrid track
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
export function readOldFields(track: Track): Track {
  track.bubbles = track.bubbles.map((bubble) => {
    if (!bubble || typeof bubble !== 'object' || !('type' in bubble)) return bubble;
    const fields = Object.entries(bubble).filter(([field]) => field !== 'fogtype' || !('type' in bubble));
    return Object.fromEntries(fields.map(([field, value]) => [field === 'type' ? 'fogtype' : field, value])) as unknown as Bubble;
  });
  return track;
}

/** What a fog waits for: its mark, or the mark an old file's fogtype stands for. */
export function markOf(bubble: Bubble): FogMark | undefined {
  return bubble.mark || (bubble.fogtype && MARK_OF_TYPE[bubble.fogtype]);
}

/** The track's ownership mode; a track that stores none is the agent's. */
export function ownershipOf(track: Track): Ownership {
  return track.ownership || 'agent';
}

/** The exact agreement in SKILL.md applies to either owner on a human-led Hybrid track. */
export function isHumanLedHybrid(track: Track): boolean {
  return track.ownership === 'hybrid' && track.guards?.includes(HUMAN_LED_GUARD) === true;
}

/** True when the human does this bubble's work: every bubble on a user track, the picked ones on a hybrid track. */
export function ownedByHuman(track: Track, b: Bubble): boolean {
  const mode = ownershipOf(track);
  return mode === 'user' || (mode === 'hybrid' && b.owner === 'user');
}

/** A bubble's stable id from the track's counter. Positions shift on move/insert/remove; ids don't. */
export function ensureId(track: Track, b: Bubble): number {
  if (b.id === undefined) {
    b.id = track.nextId || 1;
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
