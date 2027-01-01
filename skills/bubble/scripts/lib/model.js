// The bubble model: fog types and marks, ownership, which bubble is active, and how addresses resolve to bubbles.
import { BUBBLE_RANGE_REGEX } from './positions.js';
import { ErrorsModel } from './errors/model.errors.js';
import { MessageWriterService } from './message-protocol/index.js';
export { ensureId, readOldFields, withBubbleIds } from './ops/model.js';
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
/** Validate a full legacy fog type or `undefined`. Expand aliases with {@link normalizeType} first. */
export function checkType(type) {
    if (type !== undefined && !TYPES.includes(type)) {
        MessageWriterService.throwError(ErrorsModel.ERROR_FOG_TYPE_UNKNOWN(type, TYPES));
    }
}
/** Read a word as a mark: predict or research, or an old type (uk is predict, uu is research, kk and ku are no mark). */
export function normalizeMark(word) {
    if (word === undefined)
        return undefined;
    if (MARKS.includes(word))
        return word;
    const type = TYPE_ALIASES[word] || word;
    if (!TYPES.includes(type)) {
        MessageWriterService.throwError(ErrorsModel.ERROR_FOG_MARK_UNKNOWN(word, MARKS));
    }
    return MARK_OF_TYPE[type];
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
/**
 * Check whether the human works alone on this bubble.
 *
 * @param track Ownership mode for the whole plan.
 * @param bubble On a Hybrid track, the bubble whose individual assignment decides access.
 * @returns True for a user track or a Hybrid bubble assigned solely to the human.
 */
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
/**
 * Identify shared work led by the human.
 *
 * @param track Track whose ownership mode must be Hybrid for pair work.
 * @param bubble Bubble to check for the `user+agent` assignment.
 * @returns True when both conditions hold. Delegation remains a separate decision.
 */
export function isPairBubble(track, bubble) {
    return isTrackHybrid(track) && bubble.owner === 'user+agent';
}
/**
 * Determine whether to offer an ownership choice before work starts.
 *
 * @param track Track supplying the ownership mode.
 * @param bubble Candidate bubble. Fog needs planning first and completed bubbles keep their owner.
 * @returns True for a planned, unfinished Hybrid bubble with no owner.
 */
export function waitsForOwner(track, bubble) {
    const planned = bubble.state !== 'fog' && bubble.state !== 'done';
    return isTrackHybrid(track) && planned && bubble.owner === null;
}
/** Zero-based index of the first unfinished bubble or -1 if none. Callers handle draft and closed tracks. */
export function activeIndex(track) {
    return (track.bubbles || []).findIndex((b) => b.state !== 'done');
}
/** The active bubble, or null when all done. */
export function activeBubble(track) {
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
export function resolveBubble(track, addr) {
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
export function resolve(track, addr) {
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
export function resolveRange(track, spec) {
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
