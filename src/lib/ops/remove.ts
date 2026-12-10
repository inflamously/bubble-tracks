// Delete bubbles.

import { resolveRange, type Addr, type Track } from '../model.js';
import { mentionsNote, placeAmong, renumberMentions } from './mentions.js';

/** Delete a bubble (or N:M range). A note that mentions a deleted bubble by number names it by title from then on. */
export function remove(track: Track, spec: Addr): string {
  const [from, to] = resolveRange(track, spec);
  const before = [...track.bubbles];
  const gone = track.bubbles.splice(from, to - from + 1);
  const placeOf = placeAmong(track.bubbles, (removed) => `"${removed.title}" (removed)`);
  const mentions = mentionsNote(renumberMentions(before, placeOf, track.bubbles, track));
  return `removed ${gone.map((b) => `"${b.title}"`).join(', ')}${mentions}`;
}
