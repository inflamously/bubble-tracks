// Move bubbles within the track, or to another one.

import { syncBubbleData } from '../extensions/update.js';
import { resolveRange, ensureId, isTrackHybrid, startingOwner, type Addr, type Bubble, type BubbleOwnership, type Track } from '../model.js';
import { mentionsNote, placeAmong, renumberMentions } from './mentions.js';

/** Move a bubble (or N:M block) so it starts at position `to` in the resulting track. The notes that mention a shifted bubble by number follow. */
export function move(track: Track, spec: Addr, to: string | number): string {
  const [from, last] = resolveRange(track, spec);
  const originalOrder = [...track.bubbles];
  const movedBubbles = track.bubbles.splice(from, last - from + 1);

  const destinationIndex = Number(to) - 1;
  if (!Number.isInteger(destinationIndex) || destinationIndex < 0 || destinationIndex > track.bubbles.length) {
    track.bubbles.splice(from, 0, ...movedBubbles); // undo
    throw new Error(`bad position "${to}"`);
  }
  track.bubbles.splice(destinationIndex, 0, ...movedBubbles);

  const quoteTitle = (bubble: Bubble) => `"${bubble.title}"`;
  const newPositionOf = placeAmong(track.bubbles, quoteTitle);
  const updatedMentionCount = renumberMentions(originalOrder, newPositionOf, track.bubbles, track);

  const movedTitles = movedBubbles.map(quoteTitle).join(', ');
  const updateNote = mentionsNote(updatedMentionCount);
  return `moved ${movedTitles} to ${destinationIndex + 1}${updateNote}`;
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
 * Move a bubble (or N:M block) to the end of another track, state, type and hint included. They get new ids
 * from `target`'s counter, and the owner from ownerAfterMove.
 * Bubbles with a fork or side track are refused: those tracks link back here by id.
 * Notes that mention a bubble by number follow it; a bubble that ends up on the other track is named by title and track.
 */
export function moveTo(source: Track, spec: Addr, target: Track, targetName: string, sourceName?: string): string {
  const quoteTitle = (bubble: Bubble) => `"${bubble.title}"`;

  function assertNoLinkedBubbles(selectedBubbles: Bubble[]): void {
    const linkedBubbles = selectedBubbles.filter((bubble) => bubble.fork || bubble.sides?.length);
    if (!linkedBubbles.length) return;

    const linkedTitles = linkedBubbles.map(quoteTitle).join(', ');
    const verb = linkedBubbles.length === 1 ? 'has' : 'have';
    throw new Error(`${linkedTitles} ${verb} a fork or side track linked to this track — it stays here`);
  }

  /** Pair each original with its copy so extensions can follow the new local IDs. */
  function appendCopiesToTarget(destination: Track, movedBubbles: Bubble[]): Map<Bubble, Bubble> {
    const copyByOriginal = new Map<Bubble, Bubble>();
    for (const original of movedBubbles) {
      const { title, state, id: _sourceId, owner: _sourceOwner, ...otherFields } = original;
      const local: Bubble = { title, state, owner: ownerAfterMove(original, destination) };
      ensureId(destination, local);
      const copy = { ...local, ...otherFields };
      destination.bubbles.push(copy);
      copyByOriginal.set(original, copy);
    }
    return copyByOriginal;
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

  const [from, last] = resolveRange(source, spec);
  const selectedBubbles = source.bubbles.slice(from, last + 1);
  assertNoLinkedBubbles(selectedBubbles);

  // Validate both sets of identities before changing either track or its ID counter.
  const originalOrder = source.bubbles;
  const nextSource = { ...source, bubbles: [...source.bubbles] };
  const nextTarget = { ...target, bubbles: [...target.bubbles] };
  nextSource.bubbles.splice(from, selectedBubbles.length);
  const copyByOriginal = appendCopiesToTarget(nextTarget, selectedBubbles);

  if (nextTarget.extensions) {
    nextTarget.extensions = syncBubbleData(nextTarget, { source, copies: copyByOriginal });
  }
  if (nextSource.extensions) {
    nextSource.extensions = syncBubbleData(nextSource);
  }

  Object.assign(source, nextSource);
  Object.assign(target, nextTarget);
  const updatesInSource = updateSourceMentions(originalOrder);
  const updatesInCopies = updateCopyMentions(originalOrder, copyByOriginal);

  const movedTitles = selectedBubbles.map(quoteTitle).join(', ');
  const updateNote = mentionsNote(updatesInSource + updatesInCopies);
  return `moved ${movedTitles} to track "${targetName}"${updateNote}`;
}
