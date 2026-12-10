// Add a todo or fog bubble, at the end or at a position (insert).

import { ensureId, type Addr, type Bubble, type Track } from '../model.js';
import { mentionsNote, placeAmong, renumberMentions } from './mentions.js';
import { titleNote } from './rename.js';

/** `why` (fog only) is the one-line reason the fog exists; without it the message asks for one.
 *  An insert shifts the bubbles after it, so the notes that mention them by number follow. */
export function add(
  track: Track,
  title: string | undefined,
  { fog = false, at, why }: { fog?: boolean; at?: Addr; why?: string } = {}
): string {
  const bubbles = track.bubbles;
  const bubble: Bubble = fog ? { title: title || '???', state: 'fog' } : { title: title || '', state: 'todo' };
  if (!bubble.title) throw new Error('add needs a title');
  if (fog && why) bubble.why = why;
  let mentions = '';
  if (at !== undefined) {
    const pos = Number(at) - 1;
    if (!Number.isInteger(pos) || pos < 0 || pos > bubbles.length) throw new Error(`bad position "${at}"`);
    const before = [...bubbles];
    bubbles.splice(pos, 0, bubble);
    mentions = mentionsNote(renumberMentions(before, placeAmong(bubbles, (gone) => `"${gone.title}"`), before, track));
  } else {
    bubbles.push(bubble);
  }
  ensureId(track, bubble);
  if (!fog) return `added bubble "${bubble.title}"${titleNote(bubble.title)}${mentions}`;
  const n = bubbles.indexOf(bubble) + 1;
  return `added fog "${bubble.title}"` + (why ? ` — why: ${why}` : ` — no reason yet, say why it's unclear: why ${n} <text>`) + mentions;
}
