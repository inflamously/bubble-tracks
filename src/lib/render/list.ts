// The numbered listing that `show` prints: one head line per bubble, then its detail lines, indented.

import { activeIndex, boundaryOf, markOf, ownedByHuman, ownershipOf, splitHint, type Bubble, type Track } from '../model.js';
import { symbolFor, symbolsFor, type RenderOpts, type Symbols } from './symbols.js';

const DETAIL_INDENT = ' '.repeat(8);

/** The bubble's own line: the active arrow, its position, symbol, state and title, then its mark, its links and its boundary.
 *  The active bubble's boundary stands under the goal instead (see printTrack). */
function headLine(bubble: Bubble, position: number, isActive: boolean, human: boolean, symbols: Symbols): string {
  const arrow = isActive ? '→' : ' ';
  const number = String(position).padEnd(3);
  const symbol = symbolFor(bubble, isActive, symbols, human);
  const state = bubble.state.padEnd(6);
  // a stored prediction shows as predicted: the agent is done and the human's turn comes next
  const waitsFor = bubble.prediction ? 'predicted' : markOf(bubble) || bubble.fogtype; // the mark, or an old fogtype that stands for none
  const mark = waitsFor ? ` [${waitsFor}]` : '';
  const places = isActive ? undefined : boundaryOf(bubble);
  const boundary = places ? ` [${places}]` : '';
  const fork = bubble.fork ? ` ${symbols.fork} ${bubble.fork}` : '';
  const sides = (bubble.sides || []).map((side) => ` ${symbols.side} ${side}`).join('');
  return `${arrow} ${number} ${symbol} ${state} ${bubble.title}${mark}${fork}${sides}${boundary}`;
}

/** The lines under a bubble, in the order they print: owner, why, the human's words, the prediction, the hint, the findings. */
function detailLines(bubble: Bubble, showOwner: boolean): string[] {
  const lines: string[] = [];
  const hint = splitHint(bubble.hint || '').text; // an old hint's boundary prints with the others, not here
  if (showOwner) lines.push('owner: human');
  if (bubble.why) lines.push(`why: ${bubble.why}`);
  if (bubble.answer) lines.push(`human: ${bubble.answer}`);
  if (bubble.prediction) lines.push(`prediction: ${bubble.prediction}`);
  if (hint) lines.push(`↳ ${hint}`);
  (bubble.findings || []).forEach((finding, n) => lines.push(`found ${n + 1}: ${finding}`));
  return lines;
}

/** Render the bubbles of one track as a numbered listing, so each has an address. */
export function renderBubbleList(track: Track, opts?: RenderOpts): string {
  const symbols = symbolsFor(opts);
  const active = track.closed || track.draft ? -1 : activeIndex(track); // a draft is a proposal: nothing is active yet
  const hybrid = ownershipOf(track) === 'hybrid'; // on a user track every bubble is the human's, so no line says it
  const lines: string[] = [];
  (track.bubbles || []).forEach((bubble, index) => {
    const human = ownedByHuman(track, bubble);
    lines.push(headLine(bubble, index + 1, index === active, human, symbols));
    for (const detail of detailLines(bubble, human && hybrid)) lines.push(DETAIL_INDENT + detail);
  });
  return lines.join('\n');
}
