// The places a bubble's work may touch, kept apart from its hints.

import { resolve, type Addr, type Track } from '../model.js';

/** Set a bubble's boundary; "-" or empty clears it. */
export function setBoundary(track: Track, addr: Addr, places: string): string {
  const bubble = track.bubbles[resolve(track, addr)];
  if (!places || places === '-') {
    if (!bubble.boundary) return `no boundary on "${bubble.title}" to clear`;
    delete bubble.boundary;
    return `cleared boundary on "${bubble.title}"`;
  }
  bubble.boundary = places;
  return `boundary on "${bubble.title}": ${bubble.boundary}`;
}
