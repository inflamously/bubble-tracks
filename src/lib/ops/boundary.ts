// The places a bubble's work may touch, kept apart from its hints.

import { ErrorsBoundary } from '../errors/boundary.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
import { resolveBubble, type Addr, type Track } from '../model.js';

const MAX_PLACES = 5;

/** How many places a boundary names: the parts between its commas. Commas inside brackets only describe a place. */
function countPlaces(places: string): number {
  return places.replace(/\([^)]*\)/g, '').split(',').filter((place) => place.trim()).length;
}

/**
 * Check selected todo bubbles for missing boundaries without editing the track.
 *
 * @param track Track to check.
 * @param positions One-based positions to inspect, in display order.
 * @returns A warning naming the affected positions, or an empty string if none need a boundary.
 */
export function missingBoundaryWarning(track: Track, positions: number[]): string {
  const missing = positions.filter((position) => {
    const { bubble } = resolveBubble(track, position);
    return bubble.state === 'todo' && !bubble.boundary;
  });
  if (!missing.length) return '';
  if (missing.length === 1) return `⚠ no boundary on bubble ${missing[0]} — name the places it may touch: boundary ${missing[0]} <places>`;
  return `⚠ no boundary on bubbles ${missing.join(', ')} — name the places each may touch: boundary N <places>`;
}

/**
 * Set or clear the places a bubble's work may touch. Hints stay intact.
 *
 * @param track Track to update in place.
 * @param addr One-based bubble position, or `undefined` for the active bubble.
 * @param places Comma-separated places. Use `-` or an empty string to clear the boundary.
 * @param options Set `force` to replace or clear an existing boundary after confirmation.
 * @returns The change message. More than five places adds a warning without rejecting the edit.
 */
export function setBoundary(track: Track, addr: Addr, places: string, { force = false }: { force?: boolean } = {}): string {
  const { bubble } = resolveBubble(track, addr);
  const clear = !places || places === '-';
  if (clear && !bubble.boundary) return `no boundary on "${bubble.title}" to clear`;
  if (bubble.boundary && bubble.boundary !== places && !force) {
    MessageWriterService.throwError(ErrorsBoundary.ERROR_BOUNDARY_CONFIRM(bubble.title, bubble.boundary, clear));
  }
  if (clear) {
    delete bubble.boundary;
    return `cleared boundary on "${bubble.title}"`;
  }
  bubble.boundary = places;
  const count = countPlaces(places);
  const note = count > MAX_PLACES ? ` (⚠ ${count} places, about ${MAX_PLACES} at most — a wide boundary often means two bubbles)` : '';
  return `boundary on "${bubble.title}": ${places}${note}`;
}
