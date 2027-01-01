// Delete bubbles.

import { resolveRange, type Addr, type Track } from '../model.js';
import { mentionsNote, placeAmong, renumberMentions } from './mentions.js';

/**
 * Remove bubbles on a copy. Notes refer to removed bubbles by title and surviving ones by updated position.
 *
 * @param original Source track, left unchanged. The caller checks linked tracks before removal.
 * @param spec Required one-based position or inclusive range such as `2:4`.
 * @returns The proposed track, removed bubbles in their original order, and the CLI message.
 */
export function remove(original: Readonly<Track>, spec: Addr) {
  const [from, to] = resolveRange(original, spec);
  const track = structuredClone<Track>(original);
  const before = [...track.bubbles];
  const gone = track.bubbles.splice(from, to - from + 1);

  const placeOf = placeAmong(track.bubbles, (removed) => `"${removed.title}" (removed)`);
  const mentions = mentionsNote(renumberMentions(before, placeOf, track.bubbles, track));
  const message = `removed ${gone.map((b) => `"${b.title}"`).join(', ')}${mentions}`;
  return { track, bubbles: gone, message };
}
