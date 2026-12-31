// The places a bubble's work may touch, kept apart from its hints.

import { resolveBubble, type Addr, type Track } from '../model.js';

const MAX_PLACES = 5;

/** How many places a boundary names: the parts between its commas. Commas inside brackets only describe a place. */
function countPlaces(places: string): number {
  return places.replace(/\([^)]*\)/g, '').split(',').filter((place) => place.trim()).length;
}

/** The warning for the planned bubbles at these positions that have no boundary, or '' when none is missing. */
export function missingBoundaryWarning(track: Track, positions: number[]): string {
  const missing = positions.filter((position) => {
    const { bubble } = resolveBubble(track, position);
    return bubble.state === 'todo' && !bubble.boundary;
  });
  if (!missing.length) return '';
  if (missing.length === 1) return `⚠ no boundary on bubble ${missing[0]} — name the places it may touch: boundary ${missing[0]} <places>`;
  return `⚠ no boundary on bubbles ${missing.join(', ')} — name the places each may touch: boundary N <places>`;
}

/** Set a bubble's boundary; "-" or empty clears it. Replacing or clearing one needs force, after the human confirms. More than five places only warn: the boundary is still saved. */
export function setBoundary(track: Track, addr: Addr, places: string, { force = false }: { force?: boolean } = {}): string {
  const { bubble } = resolveBubble(track, addr);
  const clear = !places || places === '-';
  if (clear && !bubble.boundary) return `no boundary on "${bubble.title}" to clear`;
  if (bubble.boundary && bubble.boundary !== places && !force) {
    throw new Error(`that ${clear ? 'clears' : 'replaces'} the boundary on "${bubble.title}": ${bubble.boundary} — confirm with the human, then re-run with --force`);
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
