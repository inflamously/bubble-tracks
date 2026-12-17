// The human's notes on a bubble: three hints at most, each one added, overwritten or dropped on its own.

import { resolve, type Addr, type Bubble, type Track } from '../model.js';

const MAX_HINTS = 3;

/** The bubble's hints, checked to hold hint `position` (1-based). */
function hintsWith(bubble: Bubble, position: number): string[] {
  const hints = bubble.hints || [];
  if (hints[position - 1] === undefined) {
    throw new Error(`no hint ${position} on "${bubble.title}" — hint N M <text> overwrites hint M; a new hint can't start with a number`);
  }
  return hints;
}

/** Add a hint after the ones that are there; a fourth is refused. */
function addHint(bubble: Bubble, text: string): string {
  const hints = bubble.hints || [];
  if (hints.length >= MAX_HINTS) {
    const list = hints.map((old, index) => `\n    ${index + 1}  ${old}`).join('');
    throw new Error(`"${bubble.title}" has ${hints.length} hints, ${MAX_HINTS} at most — overwrite one with hint N M <text> --force, or drop one with hint N M -${list}`);
  }
  bubble.hints = [...hints, text];
  return `hint ${bubble.hints.length} on "${bubble.title}": ${text}`;
}

/** Overwrite one hint in place; needs force, because the old text is gone. */
function overwriteHint(bubble: Bubble, position: number, text: string | undefined, force: boolean): string {
  const hints = hintsWith(bubble, position);
  if (!text) throw new Error(`hint ${position} needs text: hint N ${position} <text> --force overwrites it (hint N ${position} - drops it)`);
  const old = hints[position - 1];
  if (!force) throw new Error(`that overwrites hint ${position} on "${bubble.title}": ${old} — re-run with --force, or add a hint instead: hint N <text>`);
  hints[position - 1] = text;
  return `hint ${position} on "${bubble.title}": "${old}" → "${text}"`;
}

/** Drop one hint; the field goes when it ends up empty. */
function dropHint(bubble: Bubble, position: number): string {
  const hints = hintsWith(bubble, position);
  const [old] = hints.splice(position - 1, 1);
  if (!hints.length) delete bubble.hints;
  return `dropped hint ${position} on "${bubble.title}": ${old}`;
}

/** Drop every hint. The boundary stays. */
function dropAllHints(bubble: Bubble): string {
  const count = (bubble.hints || []).length;
  delete bubble.hints;
  if (!count) return `no hints on "${bubble.title}" to drop`;
  return `dropped ${count} hint${count === 1 ? '' : 's'} on "${bubble.title}"`;
}

/**
 * Change a bubble's hints: text adds one, "M text" overwrites hint M (with force), "M -" drops it and "-" drops them all.
 * A todo bubble without a boundary only warns: the hint is still saved. Fog isn't planned yet and a done bubble's work is over, so they get no warning.
 */
export function hint(track: Track, addr: Addr, words: string, { force = false }: { force?: boolean } = {}): string {
  const bubble = track.bubbles[resolve(track, addr)];
  if (!words) throw new Error('hint needs text (or M - to drop hint M, - to drop all)');
  if (words === '-') return dropAllHints(bubble);
  const drop = /^(\d+) -$/.exec(words);
  if (drop) return dropHint(bubble, Number(drop[1]));

  const numbered = /^(\d+)(?:\s+([^]+))?$/.exec(words);
  const message = numbered ? overwriteHint(bubble, Number(numbered[1]), numbered[2], force) : addHint(bubble, words);
  const missing = bubble.state === 'todo' && !bubble.boundary;
  return missing ? `${message} (⚠ no boundary — name the places this bubble may touch: boundary N <places>)` : message;
}
