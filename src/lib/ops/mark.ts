// Mark a bubble as the source of a fork or a side track (the links themselves are in ../links).

import { ErrorsMark } from '../errors/mark.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
import { resolveBubble, ensureId, type Addr, type Bubble, type Track } from '../model.js';

/**
 * Link a bubble to a fork it must wait for, leaving its state unchanged.
 *
 * @param track Parent track to update in place.
 * @param addr One-based position of an unfinished bubble, or `undefined` for the active one.
 * @param childRef Relative path to the child track file.
 * @returns The linked bubble with a stable local ID for the child's parent link.
 * @throws If the bubble is done or already has a fork.
 */
export function markFork(track: Track, addr: Addr, childRef: string): Bubble & { id: number } {
  const { bubble: b } = resolveBubble(track, addr);
  if (b.state === 'done') {
    MessageWriterService.throwError(ErrorsMark.ERROR_FORK_DONE(b.title));
  }
  if (b.fork) {
    MessageWriterService.throwError(ErrorsMark.ERROR_ALREADY_FORKED(b.title, b.fork));
  }
  const id = ensureId(track, b);
  b.fork = childRef;
  return Object.assign(b, { id });
}

/**
 * Link a side track without blocking the source bubble, even if the bubble is already done.
 *
 * @param track Origin track to update in place.
 * @param addr One-based bubble position, or `undefined` for the active bubble.
 * @param childRef Relative path to append to the bubble's side tracks.
 * @returns The linked bubble with a stable local ID for the side track's origin link.
 */
export function markDiverge(track: Track, addr: Addr, childRef: string): Bubble & { id: number } {
  const { bubble: b } = resolveBubble(track, addr);
  const id = ensureId(track, b);
  b.sides = [...(b.sides || []), childRef];
  return Object.assign(b, { id });
}
