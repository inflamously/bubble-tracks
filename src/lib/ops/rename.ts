// Retitle a bubble or the track itself.

import { ErrorsRename } from '../errors/rename.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
import { resolveBubble, type Addr, type Track } from '../model.js';

/** Check the full bubble title. Only the compact track line shortens labels to 20 characters. */
const TITLE_WORDS = { min: 2, max: 4 };
const TITLE_MAX_CHARACTERS = 30;
export const TITLE_GUIDANCE = `${TITLE_WORDS.min}–${TITLE_WORDS.max} words and at most ${TITLE_MAX_CHARACTERS} characters`;

/**
 * Check title length without shortening or changing the input.
 *
 * @param title Full bubble title to check against the word and character limits.
 * @returns A warning to append to a message, or an empty string when the title fits.
 */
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

/**
 * Rename a planned bubble. Use `fill` to give a fog bubble its title.
 *
 * @param track Track to update in place.
 * @param addr One-based bubble position, or `undefined` for the active bubble.
 * @param title Nonempty replacement title, stored in full.
 * @returns The old and new titles with any length warning.
 */
export function rename(track: Track, addr: Addr, title: string): string {
  const { bubble: b } = resolveBubble(track, addr);
  if (b.state === 'fog') {
    MessageWriterService.throwError(ErrorsRename.ERROR_RENAME_FOG(b.title));
  }
  if (!title) {
    MessageWriterService.throwError(ErrorsRename.ERROR_RENAME_TITLE_MISSING);
  }
  const old = b.title;
  b.title = title;
  return `renamed "${old}" → "${title}"${titleNote(title)}`;
}

/**
 * Change the track's display title while keeping its name and file path.
 *
 * @param track Track to update in place.
 * @param title Nonempty display title for the whole track.
 * @returns A message containing the previous and new titles.
 */
export function setTitle(track: Track, title: string): string {
  if (!title) {
    MessageWriterService.throwError(ErrorsRename.ERROR_TITLE_TEXT_MISSING);
  }
  const old = track.title;
  track.title = title;
  return `track "${old}" → "${title}"`;
}
