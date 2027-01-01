// The one-line track: the status line and `tracks`, plus the status line's guard count.

import { activeIndex, bubbleAssignedToHuman, isPairBubble, type Bubble, type Track } from '../model.js';
import { paint, paintHuman, shorten, symbolFor, symbolsFor, useColor, type RenderOpts } from './symbols.js';

/**
 * Build the status line, including the track title and the path from start to finish.
 *
 * @param track Track to display. Drafts and closed tracks have no active position.
 * @param opts Symbol and color preferences. Set `context: 'current'` to show the full active label alone.
 * @returns A single line with neighbouring labels by default, or a status such as `empty` or `all done`.
 */
export function render(track: Track, opts?: RenderOpts & { context?: 'current' }): string {
  const sym = symbolsFor(opts);
  const bubbles = track.bubbles || [];
  const index = track.closed || track.draft ? -1 : activeIndex(track);
  const color = useColor(opts);
  // The bubbles the human does or drives have their own shape (◆ ◈ ◇), and are red when color is on.
  const symbol = (bubble: Bubble, i: number, around: 'track' | 'context') => {
    const human = bubbleAssignedToHuman(track, bubble) || isPairBubble(track, bubble);
    const s = symbolFor(bubble, i === index, sym, human);
    return human && bubble.state !== 'fog' ? paintHuman(color, around, s) : s;
  };
  const line = bubbles.map((bubble, i) => symbol(bubble, i, 'track')).join(sym.sep);
  const head = `${paint(color, 'title', track.title || 'Plan')}   ${paint(color, 'track', `S ${line}${line ? ' ' : ''}F`)}   `;
  if (track.closed) return head + paint(color, 'context', `${sym.lock} closed`);
  if (track.draft) return head + paint(color, 'context', `${sym.draft} draft`);
  const active = bubbles[index];
  if (!active) return head + paint(color, 'context', bubbles.length ? 'all done' : 'empty');
  if (opts?.context === 'current') {
    const label = active.state === 'fog' ? 'needs you' : active.title;
    return head + paint(color, 'context', `${symbol(active, index, 'context')} ${label}`);
  }
  const prev = bubbles[index - 1];
  const next = bubbles[index + 1];
  const here = active.state === 'fog' ? `${sym.fog} needs you` : `${symbol(active, index, 'context')} ${shorten(active.title, sym)}`;
  const context = (prev ? shorten(prev.title, sym) + sym.prev : '') + here + (next ? sym.next + shorten(next.title, sym) : '');
  return head + paint(color, 'context', context);
}

/**
 * Format the guard count to append to the compact status line.
 *
 * @param track Track whose guards are counted.
 * @param opts Symbol and color settings shared with the track line.
 * @returns A suffix including its leading spaces, or an empty string when there are no guards.
 */
export function renderGuardCount(track: Track, opts?: RenderOpts): string {
  const count = (track.guards || []).length;
  if (!count) return '';
  const sym = symbolsFor(opts);
  return '   ' + paint(useColor(opts), 'context', `${sym.guard} ${count} guard${count === 1 ? '' : 's'}`);
}
