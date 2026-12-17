// The places a bubble's work may touch, kept apart from its hint.

import { resolve, splitHint, type Addr, type Bubble, type Track } from '../model.js';

/** Move the boundary at the end of an old hint into its own field, so a bubble never has two. Returns the words that say so, or ''. */
export function detachBoundary(bubble: Bubble): string {
  const { text, boundary } = splitHint(bubble.hint || '');
  if (!boundary) return '';
  if (text) bubble.hint = text;
  else delete bubble.hint; // the hint was only its boundary
  bubble.boundary ||= boundary;
  return ` — its boundary stays: ${bubble.boundary}`;
}

/** Set a bubble's boundary; "-" or empty clears it. Places typed as `[Boundary: …]` are read without the wrapping. */
export function setBoundary(track: Track, addr: Addr, places: string): string {
  const bubble = track.bubbles[resolve(track, addr)];
  detachBoundary(bubble);
  if (!places || places === '-') {
    if (!bubble.boundary) return `no boundary on "${bubble.title}" to clear`;
    delete bubble.boundary;
    return `cleared boundary on "${bubble.title}"`;
  }
  bubble.boundary = splitHint(places).boundary || places;
  return `boundary on "${bubble.title}": ${bubble.boundary}`;
}
