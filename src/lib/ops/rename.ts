// Retitle a bubble or the track itself.

import { resolveBubble, type Addr, type Track } from '../model.js';

/** Check the full bubble title. Only the compact track line shortens labels to 20 characters. */
const TITLE_WORDS = { min: 2, max: 4 };
const TITLE_MAX_CHARACTERS = 30;
export const TITLE_GUIDANCE = `${TITLE_WORDS.min}–${TITLE_WORDS.max} words and at most ${TITLE_MAX_CHARACTERS} characters`;

/** Warn once about a proposed or saved bubble title. Always keep the full text. */
export function titleNote(title: string): string {
  const words = title.trim().split(/\s+/).filter(Boolean).length;
  const outsideWordRange = words < TITLE_WORDS.min || words > TITLE_WORDS.max;
  const wordCount = `${words} word${words === 1 ? '' : 's'}`;
  if (title.length > TITLE_MAX_CHARACTERS) {
    const counts = outsideWordRange ? `${wordCount}, ${title.length} characters` : `${title.length} characters`;
    return ` (⚠ ${counts} — use ${TITLE_GUIDANCE}. Put details in a hint.)`;
  }
  if (!outsideWordRange) return '';
  return ` (⚠ ${wordCount} — a title is ${TITLE_WORDS.min}–${TITLE_WORDS.max} words; details go in a hint)`;
}

export function rename(track: Track, addr: Addr, title: string): string {
  const { bubble: b } = resolveBubble(track, addr);
  if (b.state === 'fog') throw new Error(`"${b.title}" is fog — plan it with fill`);
  if (!title) throw new Error('rename needs a title');
  const old = b.title;
  b.title = title;
  return `renamed "${old}" → "${title}"${titleNote(title)}`;
}

/** Rename the track itself. */
export function setTitle(track: Track, title: string): string {
  if (!title) throw new Error('title needs text');
  const old = track.title;
  track.title = title;
  return `track "${old}" → "${title}"`;
}
