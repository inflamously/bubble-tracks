// Linked tracks that hold a bubble: while its fork or side track is open, remove and fog refuse it.

import * as fs from 'node:fs';
import * as store from '../store.js';
import type { Bubble } from '../model.js';
import { linked } from './follow.js';

/** A linked track is open while its file exists and it isn't closed; an unreadable one counts as open. */
function isOpen(file: string, rel: string): boolean {
  const childFile = linked(file, rel);
  if (!fs.existsSync(childFile)) return false;
  try {
    return !store.loadTrack(childFile).closed;
  } catch {
    return true;
  }
}

/**
 * Check linked tracks before removing bubbles or turning them into fog.
 *
 * @param file Source track path for resolving relative links.
 * @param bubbles Selected bubbles whose forks must be closed.
 * @param options Set `sides` for removal to check side tracks as well as forks.
 * @throws If any required link points to an open or unreadable track. Missing files are ignored.
 */
export function checkLinksClosed(file: string, bubbles: Bubble[], { sides = false }: { sides?: boolean } = {}): void {
  const held = bubbles
    .map((b) => ({ b, open: [b.fork, ...(sides ? (b.sides ?? []) : [])].filter((rel): rel is string => !!rel && isOpen(file, rel)) }))
    .filter(({ open }) => open.length);
  if (!held.length) return;
  const what = sides ? 'fork or side track' : 'fork';
  throw new Error(
    held.map(({ b, open }) => `"${b.title}" has an open ${what}: ${open.join(', ')}`).join('; ') +
      ' — close or delete it first'
  );
}
