// Following a link: where a relative link path points, and the parent bubble a fork came from.

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as store from '../store.js';
import type { Bubble, Track } from '../model.js';

/**
 * Resolve a link relative to the track that stores it.
 *
 * @param fromFile Path of the linking track file.
 * @param rel Relative path saved in a fork, side, parent or origin link.
 * @returns Absolute path of the referenced file without checking its existence.
 */
export const linked = (fromFile: string, rel: string) => path.resolve(path.dirname(fromFile), rel);

/**
 * Look up the source bubble of a fork by stable ID.
 *
 * @param childFile Path used to resolve the child's relative parent link.
 * @param child Forked track. A side track has an origin instead of a parent.
 * @param options Set `includeClosed` to follow a read-only parent during recovery or branch checks.
 * @returns Parent file, track and bubble, or `null` if the link is missing, unresolved or excluded.
 */
export function parentOf(childFile: string, child: Track, { includeClosed = false } = {}): { file: string; track: Track; bubble: Bubble } | null {
  if (!child.parent) return null;
  const file = linked(childFile, child.parent.track);
  if (!fs.existsSync(file)) return null;
  const track = store.loadTrack(file);
  if (track.closed && !includeClosed) return null;
  const bubble = track.bubbles.find((b) => b.id === child.parent!.bubble);
  return bubble ? { file, track, bubble } : null;
}
