// Move bubbles within the track, or to another one.

import { resolveRange, ensureId, ownedByHuman, ownershipOf, type Addr, type Bubble, type Track } from '../model.js';
import { mentionsNote, placeAmong, renumberMentions } from './mentions.js';

/** Move a bubble (or N:M block) so it starts at position `to` in the resulting track. The notes that mention a shifted bubble by number follow. */
export function move(track: Track, spec: Addr, to: string | number): string {
  const [from, last] = resolveRange(track, spec);
  const before = [...track.bubbles];
  const block = track.bubbles.splice(from, last - from + 1);
  const pos = Number(to) - 1;
  if (!Number.isInteger(pos) || pos < 0 || pos > track.bubbles.length) {
    track.bubbles.splice(from, 0, ...block); // undo
    throw new Error(`bad position "${to}"`);
  }
  track.bubbles.splice(pos, 0, ...block);
  const mentions = mentionsNote(renumberMentions(before, placeAmong(track.bubbles, (gone) => `"${gone.title}"`), track.bubbles, track));
  return `moved ${block.map((b) => `"${b.title}"`).join(', ')} to ${pos + 1}${mentions}`;
}

/**
 * Move a bubble (or N:M block) to the end of another track, state, type and hint included. They get new ids
 * from `target`'s counter. `owner` is kept only where it means something: on the human's bubble, in a hybrid target.
 * Bubbles with a fork or side track are refused: those tracks link back here by id.
 * Notes that mention a bubble by number follow it; a bubble that ends up on the other track is named by title and track.
 */
export function moveTo(track: Track, spec: Addr, target: Track, targetName: string, sourceName?: string): string {
  const [from, last] = resolveRange(track, spec);
  const linked = track.bubbles.slice(from, last + 1).filter((b) => b.fork || b.sides?.length);
  if (linked.length) {
    throw new Error(
      `${linked.map((b) => `"${b.title}"`).join(', ')} ${linked.length > 1 ? 'have' : 'has'} a fork or side track ` +
        'linked to this track — it stays here'
    );
  }
  const before = [...track.bubbles];
  const block = track.bubbles.splice(from, last - from + 1);
  const arrived = new Map<Bubble, Bubble>(); // each moved bubble, and the bubble it became on the target
  for (const moved of block) {
    const { title, state, id: _old, owner: _owner, ...rest } = moved;
    const b: Bubble = { title, state }; // the new id goes right after state, as on every other bubble
    ensureId(target, b);
    Object.assign(b, rest);
    if (ownershipOf(target) === 'hybrid' && ownedByHuman(track, moved)) b.owner = 'user';
    target.bubbles.push(b);
    arrived.set(moved, b);
  }
  const left = renumberMentions(before, placeAmong(track.bubbles, (gone) => `"${gone.title}" (now on track "${targetName}")`), track.bubbles, track);
  const stayed = sourceName ? `on track "${sourceName}"` : 'on the track it came from';
  const placeOnTarget = (bubble: Bubble) => {
    const there = arrived.get(bubble);
    return there ? target.bubbles.indexOf(there) + 1 : `"${bubble.title}" (${stayed})`;
  };
  const taken = renumberMentions(before, placeOnTarget, [...arrived.values()]);
  return `moved ${block.map((b) => `"${b.title}"`).join(', ')} to track "${targetName}"${mentionsNote(left + taken)}`;
}
