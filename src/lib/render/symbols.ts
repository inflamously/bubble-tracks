// What rendering is made of: the symbol sets (unicode / ascii), colors, and title shortening.

import type { Bubble } from '../model.js';

export interface RenderOpts {
  ascii?: boolean; // undefined = BUBBLES_ASCII decides
  color?: boolean;
}

export type Symbols = Record<'done' | 'active' | 'todo' | 'fog' | 'sep' | 'prev' | 'next' | 'more' | 'fork' | 'side' | 'lock' | 'draft' | 'goal' | 'guard' | 'owner' | 'humanDone' | 'humanActive' | 'humanTodo', string>;

export const SYMBOLS: { unicode: Symbols; ascii: Symbols } = {
  unicode: { done: '●', active: '◐', todo: '○', fog: '❓', sep: '──', prev: ' ‹ ', next: ' › ', more: '…', fork: '⑂', side: '↗', lock: '🔒', draft: '◌', goal: '⚑', guard: '¦', owner: '◆', humanDone: '◆', humanActive: '◈', humanTodo: '◇' },
  ascii: { done: '*', active: '@', todo: 'o', fog: '?', sep: '--', prev: ' < ', next: ' > ', more: '...', fork: 'Y', side: '/', lock: '#', draft: '~', goal: '^', guard: '!', owner: '+', humanDone: '+', humanActive: 'H', humanTodo: 'h' },
};

// ANSI colors: title dark green, track blue, prev ‹ active › next dark yellow, the human's bubbles red.
const COLORS = { title: '\x1b[32m', track: '\x1b[34m', context: '\x1b[33m', human: '\x1b[31m', reset: '\x1b[0m' };
/**
 * Color a section of the track line.
 *
 * @param on Whether ANSI colors are enabled.
 * @param color Palette entry for the section being rendered.
 * @param text Plain text to wrap with the color and reset codes.
 * @returns The original text when empty or when colors are off.
 */
export const paint = (on: boolean, color: 'title' | 'track' | 'context', text: string) =>
  on && text ? `${COLORS[color]}${text}${COLORS.reset}` : text;

/**
 * Highlight a human or shared bubble within an already colored section.
 *
 * @param on Whether ANSI colors are enabled.
 * @param around Surrounding color to restore after the red symbol.
 * @param symbol Glyph selected for this bubble.
 * @returns The decorated symbol, or the plain glyph when colors are off.
 */
export const paintHuman = (on: boolean, around: 'track' | 'context', symbol: string) =>
  on ? `${COLORS.human}${symbol}${COLORS[around]}` : symbol;

/** Color is opt-in per call (opts.color); NO_COLOR always wins. */
export function useColor(opts?: RenderOpts): boolean {
  if (process.env.NO_COLOR) return false;
  return !!(opts && opts.color);
}

/** Select ASCII or Unicode symbols. An explicit `ascii` option overrides `BUBBLES_ASCII`. */
export function symbolsFor(opts?: RenderOpts): Symbols {
  const ascii = opts && typeof opts.ascii === 'boolean' ? opts.ascii : process.env.BUBBLES_ASCII === '1';
  return ascii ? SYMBOLS.ascii : SYMBOLS.unicode;
}

/**
 * Choose the glyph for a bubble on the compact line or detailed list.
 *
 * @param bubble Bubble to render. Fog and done states take precedence over the active flag.
 * @param isActive Whether this position is the current step.
 * @param sym Symbol set from {@link symbolsFor}.
 * @param human Use the human or pair glyphs. Fog has a single glyph for all owners.
 * @returns One symbol without color codes.
 */
export function symbolFor(bubble: Bubble, isActive: boolean, sym: Symbols, human = false): string {
  if (bubble.state === 'fog') return sym.fog;
  if (bubble.state === 'done') return human ? sym.humanDone : sym.done;
  if (isActive || bubble.state === 'active') return human ? sym.humanActive : sym.active;
  return human ? sym.humanTodo : sym.todo;
}

const LABEL_MAX = 20;

/**
 * Fit a neighbouring bubble label into 20 characters, preferring a word break.
 *
 * @param title Full title, trimmed before measuring. A missing title yields an empty label.
 * @param sym Symbol set whose continuation marker counts towards the limit.
 * @returns The display label, leaving the stored title intact.
 */
export function shorten(title: string | undefined, sym: Symbols): string {
  const text = String(title || '').trim();
  if (text.length <= LABEL_MAX) return text;
  const room = LABEL_MAX - sym.more.length;
  const cut = text.slice(0, room + 1).lastIndexOf(' ');
  return text.slice(0, cut > room / 2 ? cut : room).trimEnd() + sym.more;
}
