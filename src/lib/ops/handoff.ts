// The note a fresh chat reads to resume the track.

import { ErrorsHandoff } from '../errors/handoff.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
import type { Track } from '../model.js';

/**
 * Replace the resume note and its timestamp, or remove both.
 *
 * @param track Track to update in place.
 * @param note Complete note to keep, including prior context that still applies. Use `-` to clear it.
 * @param now Time of the update, stored to the minute in UTC. Defaults to the current time.
 * @returns A confirmation that the note was saved or cleared.
 */
export function setHandoff(track: Track, note: string, now = new Date()): string {
  if (!note) {
    MessageWriterService.throwError(ErrorsHandoff.ERROR_HANDOFF_NOTE_MISSING);
  }
  if (note === '-') {
    delete track.handoff;
    return 'cleared the handoff note';
  }
  track.handoff = { note, at: now.toISOString().slice(0, 16).replace('T', ' ') + ' UTC' };
  return 'saved the handoff note';
}
