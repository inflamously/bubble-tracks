// Title sync: a fork and the bubble it came from keep the same title, whichever side is renamed.

import * as fs from 'node:fs';
import * as store from '../store.js';
import type { WorkspaceLock } from '../journaler/lock.js';
import type { Bubble, Track } from '../model.js';
import { linked, parentOf } from './follow.js';

/**
 * Propagate a renamed fork to its parent bubble and refresh the child's stored link title.
 *
 * @param lock Workspace writer lock for both files.
 * @param childFile Path of the renamed child.
 * @param child Track carrying the new title and parent link.
 * @returns A message identifying the renamed parent or an empty string if no sync was needed.
 */
export function syncTitle(lock: WorkspaceLock, childFile: string, child: Track): string {
  const p = parentOf(childFile, child);
  if (!p || !child.parent || !child.title || p.bubble.title === child.title) return '';
  p.bubble.title = child.title;
  child.parent.title = child.title;
  store.saveLockedTrack(lock, p.file, p.track);
  store.saveLockedTrack(lock, childFile, child);
  return `parent bubble #${p.bubble.id} in ${child.parent.track} renamed too`;
}

/**
 * Propagate a renamed parent bubble to its open fork, including the child's copy of the parent title.
 *
 * @param lock Workspace writer lock for the linked save.
 * @param file Path of the parent track.
 * @param bubble Renamed bubble with the optional relative fork path.
 * @returns A message naming the updated fork, or an empty string for absent or closed children.
 */
export function syncForkTitle(lock: WorkspaceLock, file: string, bubble: Bubble): string {
  if (!bubble.fork) return '';
  const childFile = linked(file, bubble.fork);
  if (!fs.existsSync(childFile)) return '';
  const child = store.loadTrack(childFile);
  if (child.closed) return '';
  child.title = bubble.title;
  if (child.parent) child.parent.title = bubble.title;
  store.saveLockedTrack(lock, childFile, child);
  return `fork ${bubble.fork} renamed too`;
}
