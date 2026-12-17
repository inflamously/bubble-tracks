// The human's note on a bubble.

import { boundaryOf, resolve, splitHint, type Addr, type Bubble, type Track } from '../model.js';
import { detachBoundary } from './boundary.js';

/** Clear the note. A boundary the hint carried stays on the bubble. */
function clearHint(bubble: Bubble): string {
  const kept = detachBoundary(bubble);
  delete bubble.hint;
  return `cleared hint on "${bubble.title}"${kept}`;
}

/** Save a text that ends with its own boundary: that one replaces the bubble's. */
function setHintWithBoundary(bubble: Bubble, text: string): string {
  delete bubble.boundary;
  bubble.hint = text;
  return `hint on "${bubble.title}": ${text}`;
}

/** Save a text alone: the bubble's boundary stays. A todo bubble without one only warns: fog isn't planned yet, and a done bubble's work is over. */
function setHintText(bubble: Bubble, text: string): string {
  const kept = detachBoundary(bubble);
  bubble.hint = text;
  const missing = bubble.state === 'todo' && !boundaryOf(bubble);
  const note = missing ? ' (⚠ no [Boundary: …] at the end — name the places this bubble may touch)' : '';
  return `hint on "${bubble.title}": ${text}${kept}${note}`;
}

/** Attach a note to a bubble; "-" or empty clears it. */
export function hint(track: Track, addr: Addr, text: string): string {
  const bubble = track.bubbles[resolve(track, addr)];
  if (!text || text === '-') return clearHint(bubble);
  return splitHint(text).boundary ? setHintWithBoundary(bubble, text) : setHintText(bubble, text);
}
