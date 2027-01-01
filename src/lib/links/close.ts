// Closing: a closed track is finished and read-only for good, and so is every fork under it (side tracks stay open).

import * as path from 'node:path';
import * as store from '../store.js';
import type { WorkspaceLock } from '../journaler/lock.js';
import type { Track } from '../model.js';
import { forkTree, type Fork } from './tree.js';

/** What closing forks has to say: one line per fork, and one error per fork that couldn't be closed. */
export interface ClosedForks {
  lines: string[];
  errors: string[];
}

/** `"<name>"` of a track file. */
export const trackLabel = (file: string) => `"${path.basename(file, '.json')}"`;

/**
 * Close open forks in traversal order and continue after individual save failures.
 *
 * @param lock Writer lock shared by all tracks being closed.
 * @param forks Descendants returned by `forkTree`, parents before their children.
 * @param at Closure timestamp shared with the root track.
 * @returns Status lines and a separate list of save errors for retry.
 */
export function closeForks(lock: WorkspaceLock, forks: Fork[], at: string): ClosedForks {
  const lines: string[] = [];
  const errors: string[] = [];
  for (const f of forks) {
    if (!f.track) lines.push(`  fork ${trackLabel(f.file)}: ${f.problem}`);
    else if (f.track.closed) lines.push(`  fork ${trackLabel(f.file)}: already closed`);
    else {
      try {
        f.track.closed = { at };
        store.saveLockedTrack(lock, f.file, f.track);
        lines.push(`  closed fork ${trackLabel(f.file)}`);
      } catch (err) {
        errors.push(`  fork ${trackLabel(f.file)}: not closed (${(err as Error).message}) — re-run close to retry`);
      }
    }
  }
  return { lines, errors };
}

/**
 * Close a nonempty track and its open forks once every bubble is done.
 *
 * @param lock Writer lock for the track and its forks.
 * @param file Root track path used to resolve child links.
 * @param track Loaded track to mark closed and save in place.
 * @returns Closure and error messages, or an empty list if no closure was needed.
 */
export function closeIfDone(lock: WorkspaceLock, file: string, track: Track): string[] {
  if (track.closed || !track.bubbles.length || !track.bubbles.every((b) => b.state === 'done')) return [];
  const at = new Date().toISOString();
  track.closed = { at };
  store.saveLockedTrack(lock, file, track);
  const open = forkTree(file, track).filter((f) => !f.track || !f.track.closed);
  const { lines, errors } = closeForks(lock, open, at);
  return [`all done — closed track ${trackLabel(file)}: read-only from now on; a follow-up is a diverge or a new track`, ...lines, ...errors];
}
