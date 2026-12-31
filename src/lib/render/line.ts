// The one-line track: the status line and `tracks`, plus the status line's guard count.

import { activeIndex, bubbleAssignedToHuman, isPairBubble, type Bubble, type Track } from '../model.js';
import { paint, paintHuman, shorten, symbolFor, symbolsFor, useColor, type RenderOpts } from './symbols.js';

/** One-line render: `Title   S ●──●──◐──❓ F   prev ‹ ◐ active › next`, or `… F   🔒 closed` / `◌ draft` / `all done` / `empty` (nothing active). */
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

/** The status line's guard count after the line: `   ¦ 2 guards`, or '' when the track has none. */
export function renderGuardCount(track: Track, opts?: RenderOpts): string {
  const count = (track.guards || []).length;
  if (!count) return '';
  const sym = symbolsFor(opts);
  return '   ' + paint(useColor(opts), 'context', `${sym.guard} ${count} guard${count === 1 ? '' : 's'}`);
}
