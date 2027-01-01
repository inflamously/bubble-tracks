// Move bubbles within the track, or to another one.

import { ErrorsMove } from '../errors/move.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
import { resolveRange, ensureId, isTrackHybrid, startingOwner, type Addr, type Bubble, type BubbleOwnership, type Track } from '../model.js';
import { mentionsNote, placeAmong, renumberMentions } from './mentions.js';

/** Older tracks can have bubbles without a local ID. The destination always assigns one. */
export interface BubbleTransfer {
  readonly sourceId: number | undefined;
  readonly targetId: number;
}

/**
 * Reorder a block on a copy, keeping its IDs and updating numbered references.
 *
 * @param original Source track, left unchanged.
 * @param spec Required one-based position or inclusive range such as `2:4`.
 * @param to One-based position of the block's first bubble in the final order.
 * @returns The proposed track, the moved bubbles in order, and the CLI message.
 * @example
 * lib.ops.move(track, '2:3', 4); // The two bubbles end up at positions 4 and 5.
 */
export function move(original: Readonly<Track>, spec: Addr, to: string | number) {
  const [from, last] = resolveRange(original, spec);
  const count = last - from + 1;
  const destinationIndex = Number(to) - 1;
  if (!Number.isInteger(destinationIndex) || destinationIndex < 0 || destinationIndex > original.bubbles.length - count) {
    MessageWriterService.throwError(ErrorsMove.ERROR_POSITION_INVALID(to));
  }

  const track = structuredClone<Track>(original);
  const originalOrder = [...track.bubbles];
  const movedBubbles = track.bubbles.splice(from, count);
  track.bubbles.splice(destinationIndex, 0, ...movedBubbles);

  const quoteTitle = (bubble: Bubble) => `"${bubble.title}"`;
  const newPositionOf = placeAmong(track.bubbles, quoteTitle);
  const updatedMentionCount = renumberMentions(originalOrder, newPositionOf, track.bubbles, track);

  const movedTitles = movedBubbles.map(quoteTitle).join(', ');
  const updateNote = mentionsNote(updatedMentionCount);
  const message = `moved ${movedTitles} to ${destinationIndex + 1}${updateNote}`;
  return { track, bubbles: movedBubbles, message };
}

/**
 * Who owns a bubble on the track it moves to. A fog nobody has taken stays that way. A user or agent track decides
 * for all its other bubbles. A hybrid track keeps the owner, but on an open bubble of the agent's the human chooses again:
 * they delegated it on the old track, not on this one.
 */
function ownerAfterMove(bubble: Bubble, target: Track): BubbleOwnership {
  if (bubble.state === 'fog' && bubble.owner === null) {
    return null;
  }
  const delegatedElsewhere = bubble.owner === 'agent' && bubble.state !== 'done';
  return isTrackHybrid(target) && !delegatedElsewhere ? bubble.owner : startingOwner(target);
}

/**
 * Append copies to another track with new local IDs and the destination's ownership rules.
 * References across tracks use titles and track names. Neither input is modified.
 *
 * @param originalSource Track the bubbles leave.
 * @param spec Required one-based position or inclusive range in the source.
 * @param originalTarget Destination track before the move.
 * @param targetName Destination name for the message and references left in the source.
 * @param sourceName Origin name for references in moved notes. Omit for a generic description.
 * @returns Both proposed tracks, source-to-target ID pairs for extensions, and the CLI message.
 * @throws If a selected bubble has a fork or side track linked by its source ID.
 */
export function moveTo(originalSource: Readonly<Track>, spec: Addr, originalTarget: Readonly<Track>, targetName: string, sourceName?: string) {
  const quoteTitle = (bubble: Bubble) => `"${bubble.title}"`;

  function assertNoLinkedBubbles(selectedBubbles: Bubble[]): void {
    const linkedBubbles = selectedBubbles.filter((bubble) => bubble.fork || bubble.sides?.length);
    if (!linkedBubbles.length) return;

    MessageWriterService.throwError(ErrorsMove.ERROR_MOVE_LINKED(linkedBubbles));
  }

  /** Keep bubble references local to note rewriting. Hooks receive only the ID pairs. */
  function appendCopiesToTarget(destination: Track, movedBubbles: Bubble[]) {
    const copyByOriginal = new Map<Bubble, Bubble>();
    const transfers: BubbleTransfer[] = [];
    for (const original of movedBubbles) {
      const { title, state, id: sourceId, owner: _sourceOwner, ...otherFields } = original;
      const local: Bubble = { title, state, owner: ownerAfterMove(original, destination) };
      const targetId = ensureId(destination, local);
      const copy = { ...local, ...otherFields };
      destination.bubbles.push(copy);
      copyByOriginal.set(original, copy);
      transfers.push({ sourceId, targetId });
    }
    return { copyByOriginal, transfers };
  }

  function updateSourceMentions(originalOrder: Bubble[]): number {
    const describeMovedBubble = (bubble: Bubble) => `${quoteTitle(bubble)} (now on track "${targetName}")`;
    const placeOnSource = placeAmong(source.bubbles, describeMovedBubble);
    return renumberMentions(originalOrder, placeOnSource, source.bubbles, source);
  }

  function updateCopyMentions(originalOrder: Bubble[], copyByOriginal: Map<Bubble, Bubble>): number {
    const sourceLocation = sourceName ? `on track "${sourceName}"` : 'on the track it came from';
    const placeOnTarget = (original: Bubble) => {
      const copy = copyByOriginal.get(original);
      if (copy) return target.bubbles.indexOf(copy) + 1;
      return `${quoteTitle(original)} (${sourceLocation})`;
    };
    // Only the new copies have notes that still use the source's numbering.
    const targetCopies = [...copyByOriginal.values()];
    return renumberMentions(originalOrder, placeOnTarget, targetCopies);
  }

  const [from, last] = resolveRange(originalSource, spec);
  assertNoLinkedBubbles(originalSource.bubbles.slice(from, last + 1));

  const source = structuredClone<Track>(originalSource);
  const target = structuredClone<Track>(originalTarget);
  const originalOrder = [...source.bubbles];
  const selectedBubbles = source.bubbles.splice(from, last - from + 1);
  const { copyByOriginal, transfers } = appendCopiesToTarget(target, selectedBubbles);
  const updatesInSource = updateSourceMentions(originalOrder);
  const updatesInCopies = updateCopyMentions(originalOrder, copyByOriginal);

  const movedTitles = selectedBubbles.map(quoteTitle).join(', ');
  const updateNote = mentionsNote(updatesInSource + updatesInCopies);
  const message = `moved ${movedTitles} to track "${targetName}"${updateNote}`;
  return { source, target, transfers, message };
}
