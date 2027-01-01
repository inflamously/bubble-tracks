// The bubble model: fog types and marks, ownership, which bubble is active, and how addresses resolve to bubbles.

import type { ExtensionNamespaces } from './extensions/extensions.types.js';
import type { TrackHint } from './ops/model.js';
import { BUBBLE_RANGE_REGEX } from './positions.js';
import { ErrorsModel } from './errors/model.errors.js';
import { MessageWriterService } from './message-protocol/index.js';

export { ensureId, readOldFields, withBubbleIds, type TrackHint } from './ops/model.js';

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

/** One-based bubble position. Only operations that accept ranges allow `N:M`. Check the operation before passing `undefined`. */
export type Addr = string | number | undefined;

export type BubbleState = 'todo' | 'active' | 'fog' | 'done';

/** Who does a bubble's work: the human, the agent, or both as a pair that the human drives. null = nobody has chosen yet. */
export type BubbleOwnership = 'user' | 'agent' | 'user+agent' | null;

/** The owner a planned bubble starts with. On a user or agent track every bubble has this one; on a hybrid track the human chooses. */
const OWNER_OF_MODE: Record<Ownership, BubbleOwnership> = { user: 'user', hybrid: null, agent: 'agent' };

/** One task in a track. The first unfinished bubble is active even when its stored state is `todo`. */
export interface Bubble {
  title: string;
  state: BubbleState;
  /** Stable track-local ID. A bubble's position can change independently of its ID. */
  id?: number;
  fogtype?: FogType; // the old fog classification, called type in old files (see readOldFields): still read (see markOf), no longer written
  mark?: FogMark; // what the fog waits for: predict or research
  /** Proposed title for a fog bubble. Filling the bubble consumes the proposal. */
  prediction?: string;
  /** Legacy format used by the current CLI. Holds up to three mutable notes without authors or timestamps. */
  hints?: string[];
  /** Comma-separated places this bubble's work may touch. Stored separately from its hints. */
  boundary?: string;
  /** Who does the work. On a Hybrid track, null means the decision is still open. */
  owner: BubbleOwnership;
  /** Reason the bubble was unclear. Remains after the fog is filled. */
  why?: string;
  /** Human reply recorded while the bubble was fog. Remains after filling it. */
  answer?: string;
  /** Research notes in display order, each with its source. */
  findings?: string[];
  fork?: string; // child track this bubble waits for
  sides?: string[]; // side tracks that diverged from it
}

/** A checked bubble address and its zero-based position in the track. */
export interface ResolvedBubble {
  index: number;
  bubble: Bubble;
}

/** A link from a child track back to the bubble it came from. */
export interface Link {
  /** Path to the source track, relative to the file containing this link. */
  track: string;
  /** Stable ID of the source bubble in the linked track. */
  bubble: number;
  title: string;
}

/** A plan in display order. Track filenames and the current selection are stored separately. */
export interface Track {
  title?: string;
  goal?: string; // the one end result every bubble serves
  guards?: string[]; // what not to do on the way: soft rules read before acting
  /** Append-only history for the track and its bubbles. The current CLI still edits Bubble.hints. */
  readonly hints?: readonly TrackHint[];
  ownership?: Exclude<Ownership, 'agent'>; // who does the bubbles' work; agent is the default and isn't stored
  draft?: true; // a proposal the human hasn't approved yet: nothing on it is active, and no work starts
  extensions?: ExtensionNamespaces;
  bubbles: Bubble[];
  /** Next local bubble ID to assign. Older tracks can omit this counter. */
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

/** Validate a full legacy fog type or `undefined`. Expand aliases with {@link normalizeType} first. */
export function checkType(type: string | undefined): asserts type is FogType | undefined {
  if (type !== undefined && !(TYPES as readonly string[]).includes(type)) {
    MessageWriterService.throwError(ErrorsModel.ERROR_FOG_TYPE_UNKNOWN(type, TYPES));
  }
}

/** Read a word as a mark: predict or research, or an old type (uk is predict, uu is research, kk and ku are no mark). */
export function normalizeMark(word: string | undefined): FogMark | undefined {
  if (word === undefined) return undefined;
  if ((MARKS as readonly string[]).includes(word)) return word as FogMark;
  const type = TYPE_ALIASES[word] || word;
  if (!(TYPES as readonly string[]).includes(type)) {
    MessageWriterService.throwError(ErrorsModel.ERROR_FOG_MARK_UNKNOWN(word, MARKS));
  }
  return MARK_OF_TYPE[type as FogType];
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

/**
 * Check whether the human works alone on this bubble.
 *
 * @param track Ownership mode for the whole plan.
 * @param bubble On a Hybrid track, the bubble whose individual assignment decides access.
 * @returns True for a user track or a Hybrid bubble assigned solely to the human.
 */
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

/**
 * Identify shared work led by the human.
 *
 * @param track Track whose ownership mode must be Hybrid for pair work.
 * @param bubble Bubble to check for the `user+agent` assignment.
 * @returns True when both conditions hold. Delegation remains a separate decision.
 */
export function isPairBubble(track: Track, bubble: Bubble): boolean {
  return isTrackHybrid(track) && bubble.owner === 'user+agent';
}

/**
 * Determine whether to offer an ownership choice before work starts.
 *
 * @param track Track supplying the ownership mode.
 * @param bubble Candidate bubble. Fog needs planning first and completed bubbles keep their owner.
 * @returns True for a planned, unfinished Hybrid bubble with no owner.
 */
export function waitsForOwner(track: Track, bubble: Bubble): boolean {
  const planned = bubble.state !== 'fog' && bubble.state !== 'done';
  return isTrackHybrid(track) && planned && bubble.owner === null;
}

/** Zero-based index of the first unfinished bubble or -1 if none. Callers handle draft and closed tracks. */
export function activeIndex(track: Track): number {
  return (track.bubbles || []).findIndex((b) => b.state !== 'done');
}

/** The active bubble, or null when all done. */
export function activeBubble(track: Track): Bubble | null {
  return track.bubbles?.[activeIndex(track)] ?? null;
}

/**
 * Look up one bubble by its current position.
 *
 * @param track Track whose bubble array supplies the display order.
 * @param addr One-based number or numeric string. Omitted, null and empty addresses select the first unfinished bubble.
 * @returns A reference to the original bubble and its zero-based array index.
 * @throws If the requested position is invalid or there is no active bubble for an omitted address.
 */
export function resolveBubble(track: Track, addr?: Addr | null): ResolvedBubble {
  const useActive = addr === undefined || addr === null || addr === '';
  const index = useActive ? activeIndex(track) : Number(addr) - 1;

  if (useActive && index === -1) {
    MessageWriterService.throwError(ErrorsModel.ERROR_NO_ACTIVE_BUBBLE(!!track.bubbles?.length));
  }

  if (!Number.isInteger(index) || index < 0) {
    MessageWriterService.throwError(ErrorsModel.ERROR_BUBBLE_ADDRESS_INVALID(addr));
  }

  const bubble = track.bubbles[index];
  if (!bubble) {
    MessageWriterService.throwError(ErrorsModel.ERROR_BUBBLE_NOT_FOUND(addr));
  }

  return { index, bubble };
}

/**
 * Resolve a single display position for indexing an array.
 *
 * @param track Track to search.
 * @param addr One-based position, or omit to select the first unfinished bubble.
 * @returns A zero-based index. Use {@link resolveBubble} to get the bubble as well.
 */
export function resolve(track: Track, addr?: string | number | null): number {
  return resolveBubble(track, addr).index;
}

/**
 * Validate an explicit position or consecutive block of bubbles.
 *
 * @param track Track whose length bounds the selection.
 * @param spec Required one-based position or inclusive `N:M` range. There is no active-bubble default.
 * @returns Zero-based inclusive endpoints. For `2:4` the result is `[1, 3]`. Slice through `to + 1`.
 * @throws If the range is missing, reversed, malformed or outside the track.
 */
export function resolveRange(track: Track, spec: string | number | undefined): [number, number] {
  const range = BUBBLE_RANGE_REGEX.exec(String(spec || ''))?.groups;
  if (!range) {
    MessageWriterService.throwError(ErrorsModel.ERROR_BUBBLE_RANGE_SYNTAX(spec));
  }
  const from = Number(range.from);
  const to = Number(range.to ?? range.from);
  if (from < 1 || to < from) {
    MessageWriterService.throwError(ErrorsModel.ERROR_BUBBLE_RANGE_INVALID(spec));
  }
  if (!track.bubbles[to - 1]) {
    MessageWriterService.throwError(ErrorsModel.ERROR_BUBBLE_NOT_FOUND(to));
  }
  return [from - 1, to - 1];
}
