// Wording and list formatting used by several track operations.

import type { Addr, Bubble } from '../model.js';

export const CONFIRM_FORCE = 'confirm with the human, then re-run with --force';
export const ERROR_POSITION_INVALID = (position: Addr) => `bad position "${position}"`;

/** Show the current hints or guards with the positions used to edit them. */
export function numberedList(entries: readonly string[]): string {
  return entries.map((text, index) => `\n    ${index + 1}  ${text}`).join('');
}

/** Name the completed bubbles that prevent a change. */
export function doneBubbles(bubbles: readonly Bubble[]): string {
  const titles = bubbles.map(bubble => `"${bubble.title}"`).join(', ');
  return `${titles} ${bubbles.length > 1 ? 'are' : 'is'} done`;
}
