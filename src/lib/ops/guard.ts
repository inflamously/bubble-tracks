// What not to do on the way (the track's guards), set by the plan step and read before acting.

import { ErrorsGuard } from '../errors/guard.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
import type { Track } from '../model.js';

const guardCount = (n: number) => `${n} guard${n === 1 ? '' : 's'}`;

/** The track's guards, checked to hold guard n (1-based). */
function guardsWith(track: Track, n: number, action: 'rewrite' | 'drop'): string[] {
  const guards = track.guards;
  if (!guards || guards[n - 1] === undefined) {
    MessageWriterService.throwError(ErrorsGuard.ERROR_GUARD_NOT_FOUND(n, action));
  }
  return guards;
}

/**
 * Append a rule describing what to avoid while working on the track.
 *
 * @param track Track to update in place.
 * @param text Guard wording after CLI parsing.
 * @returns The new guard's one-based number and wording.
 */
export function addGuard(track: Track, text: string): string {
  track.guards = [...(track.guards || []), text];
  return `guard ${track.guards.length}: ${text}`;
}

/**
 * Replace a guard without renumbering the others.
 *
 * @param track Track to update in place.
 * @param n One-based position of an existing guard.
 * @param text Complete replacement wording.
 * @returns A message containing both versions.
 */
export function rewriteGuard(track: Track, n: number, text: string): string {
  const guards = guardsWith(track, n, 'rewrite');
  const old = guards[n - 1];
  guards[n - 1] = text;
  return `guard ${n}: "${old}" → "${text}"`;
}

/**
 * Remove one guard and renumber any that follow it.
 *
 * @param track Track to update in place.
 * @param n One-based position of an existing guard.
 * @returns A message identifying the removed rule.
 */
export function dropGuard(track: Track, n: number): string {
  const guards = guardsWith(track, n, 'drop');
  const [old] = guards.splice(n - 1, 1);
  if (!guards.length) delete track.guards;
  return `dropped guard ${n}: ${old}`;
}

/**
 * Clear the entire guard list after confirmation.
 *
 * @param track Track to update in place.
 * @param options Set `force` to confirm removal. Without it, an error lists any existing guards.
 * @returns The number removed or a message that there were none.
 */
export function dropAllGuards(track: Track, { force = false }: { force?: boolean } = {}): string {
  const guards = track.guards || [];
  if (!guards.length) return 'no guards to drop';
  const count = guardCount(guards.length);
  if (!force) {
    MessageWriterService.throwError(ErrorsGuard.ERROR_GUARD_DROP_ALL_CONFIRM(count, guards));
  }
  delete track.guards;
  return `dropped ${count}`;
}
