// Add a todo or fog bubble, at the end or at a position (insert).

import { ErrorsAdd } from '../errors/add.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
import { ensureId, startingOwner, type Addr, type Bubble, type Track } from '../model.js';
import { mentionsNote, placeAmong, renumberMentions } from './mentions.js';
import { titleNote } from './rename.js';

interface AddOptions {
  fog?: boolean; // Create unassigned fog instead of a todo.
  at?: Addr; // One-based insertion position up to length + 1. Omit to append.
  why?: string; // Reason for fog. Ignored for a todo.
}

export interface AddResult {
  track: Track;
  bubble: Bubble;
  message: string;
}

/** A fog has no owner yet: fill gives it the one its track starts with. */
function createBubble(track: Track, title: string | undefined, { fog, why }: AddOptions): Bubble {
  if (fog) return { title: title || '???', state: 'fog', owner: null, ...(why && { why }) };
  if (!title) {
    MessageWriterService.throwError(ErrorsAdd.ERROR_ADD_TITLE_MISSING);
  }
  return { title, state: 'todo', owner: startingOwner(track) };
}

/** Put the bubble at position `at`. The bubbles after it shift, so the notes that mention them by number follow: returns the note on that. */
function insertAt(track: Track, bubble: Bubble, at: Addr): string {
  const index = Number(at) - 1;
  if (!Number.isInteger(index) || index < 0 || index > track.bubbles.length) {
    MessageWriterService.throwError(ErrorsAdd.ERROR_POSITION_INVALID(at));
  }

  const before = [...track.bubbles];
  track.bubbles.splice(index, 0, bubble);

  const placeAfterInsert = placeAmong(track.bubbles, (gone) => `"${gone.title}"`);
  return mentionsNote(renumberMentions(before, placeAfterInsert, before, track));
}

/** What the CLI says about the new bubble; a fog without a reason asks for one. */
function describeAdded(track: Track, bubble: Bubble): string {
  if (bubble.state !== 'fog') return `added bubble "${bubble.title}"${titleNote(bubble.title)}`;

  const position = track.bubbles.indexOf(bubble) + 1;
  const reason = bubble.why ? `why: ${bubble.why}` : `no reason yet, say why it's unclear: why ${position} <text>`;
  return `added fog "${bubble.title}" — ${reason}`;
}

/**
 * Append or insert a bubble on a copy, updating numbered references after an insertion.
 *
 * @param original Source track, left unchanged.
 * @param title Required for a todo. An unnamed fog bubble gets `???`.
 * @param options Set `at` to a one-based insertion position, or omit it to append.
 *   Use `fog: true` for an unplanned bubble and `why` for its optional reason.
 * @returns The proposed track, its new bubble with a local ID, and the CLI message.
 * @example
 * lib.ops.add(track, undefined, { at: 2, fog: true, why: 'Waiting for a file format' });
 */
export function add(original: Readonly<Track>, title: string | undefined, options: AddOptions = {}): AddResult {
  const track: Track = structuredClone(original);
  const bubble = createBubble(track, title, options);
  let mentions = '';

  if (options.at === undefined) {
    track.bubbles.push(bubble);
  } else {
    mentions = insertAt(track, bubble, options.at);
  }

  ensureId(track, bubble);

  const message = describeAdded(track, bubble) + mentions;
  return { track, bubble, message };
}
