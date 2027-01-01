// Reading links for display and for close: a link's label, and every fork under a track.

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as store from '../store.js';
import type { Link, Track } from '../model.js';
import { linked } from './follow.js';

/**
 * Format a link using the bubble's current position and title.
 *
 * @param fromFile Path of the track containing the link.
 * @param link Relative source track path, stable bubble ID and saved fallback title.
 * @returns A numbered label, or just the saved title when the source cannot be resolved.
 */
export function linkLabel(fromFile: string, link: Link): string {
  try {
    const track = store.loadTrack(linked(fromFile, link.track));
    for (const [i, bubble] of track.bubbles.entries()) {
      if (bubble.id === link.bubble) return `#${i + 1} "${bubble.title}"`;
    }
  } catch {
    /* missing or unreadable: fall back to the title */
  }
  return `"${link.title}"`;
}

/** A fork under a track: its file, and its track, or why it couldn't be loaded. */
export interface Fork {
  file: string;
  track: Track | null;
  problem?: string;
}

/**
 * Traverse forks in parent-first order, leaving side tracks out.
 *
 * @param file Root track path for resolving nested links.
 * @param track Track whose descendants should be listed.
 * @param seen Set of absolute paths updated during recursion to skip repeated links and cycles.
 * @returns Descendants with either the loaded track or a description of the read failure.
 */
export function forkTree(file: string, track: Track, seen = new Set([path.resolve(file)])): Fork[] {
  const out: Fork[] = [];
  for (const b of track.bubbles) {
    if (!b.fork) continue;
    const childFile = linked(file, b.fork);
    if (seen.has(childFile)) continue;
    seen.add(childFile);
    if (!fs.existsSync(childFile)) {
      out.push({ file: childFile, track: null, problem: 'missing, skipped' });
      continue;
    }
    try {
      const child = store.loadTrack(childFile);
      out.push({ file: childFile, track: child });
      out.push(...forkTree(childFile, child, seen));
    } catch (err) {
      out.push({ file: childFile, track: null, problem: `unreadable, skipped (${(err as Error).message})` });
    }
  }
  return out;
}
