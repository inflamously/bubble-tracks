// What not to do on the way (the track's guards), set by the plan step and read before acting.

import { HUMAN_LED_GUARD, type Track } from '../model.js';

/** A guard text without case, spacing and the last full stop: the differences that don't change the agreement. */
const plainText = (text: string) => text.replace(/\s+/g, '').replace(/\.$/, '').toLowerCase();

const PLAIN_AGREEMENT = plainText(HUMAN_LED_GUARD);

const guardCount = (n: number) => `${n} guard${n === 1 ? '' : 's'}`;

/** The track's guards, checked to hold guard n (1-based). */
function guardsWith(track: Track, n: number, what = ''): string[] {
  const guards = track.guards;
  if (!guards || guards[n - 1] === undefined) throw new Error(`no guard ${n}${what}`);
  return guards;
}

/**
 * The text to save. On a hybrid track the human-led agreement gets its exact wording back when only case, spacing or the
 * last full stop differ. Any other wording stays as typed: whether it means the agreement is for the skill to settle.
 */
function guardText(track: Track, text: string): string {
  return track.ownership === 'hybrid' && plainText(text) === PLAIN_AGREEMENT ? HUMAN_LED_GUARD : text;
}

const correctionNote = (typed: string, saved: string) => (saved === typed ? '' : ' (saved in the exact wording of the human-led agreement)');

/** Append a guard: a rule of what not to do. */
export function addGuard(track: Track, text: string): string {
  const saved = guardText(track, text);
  track.guards = [...(track.guards || []), saved];
  return `guard ${track.guards.length}: ${saved}${correctionNote(text, saved)}`;
}

/** Rewrite guard n in place, keeping its position. */
export function rewriteGuard(track: Track, n: number, text: string): string {
  const guards = guardsWith(track, n, " — guard N <text> rewrites guard N; a new guard can't start with a number");
  const old = guards[n - 1];
  const saved = guardText(track, text);
  guards[n - 1] = saved;
  return `guard ${n}: "${old}" → "${saved}"${correctionNote(text, saved)}`;
}

/** Drop guard n; the field goes when it ends up empty. */
export function dropGuard(track: Track, n: number): string {
  const guards = guardsWith(track, n);
  const [old] = guards.splice(n - 1, 1);
  if (!guards.length) delete track.guards;
  return `dropped guard ${n}: ${old}`;
}

/** Drop every guard; needs force, after the human confirms. */
export function dropAllGuards(track: Track, { force = false }: { force?: boolean } = {}): string {
  const guards = track.guards || [];
  if (!guards.length) return 'no guards to drop';
  if (!force) {
    const list = guards.map((g, i) => `\n    ${i + 1}  ${g}`).join('');
    throw new Error(`dropping all ${guardCount(guards.length)} — confirm with the human, then re-run with --force${list}`);
  }
  delete track.guards;
  return `dropped ${guardCount(guards.length)}`;
}
