// The numbered listing that `show` prints: one head line per bubble, then its detail lines, indented.
// After a change it can be short: a bubble whose notes are left out keeps its head line.

import { activeIndex, markOf, bubbleAssignedToHuman, ownershipOf, type Bubble, type Track } from '../model.js';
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
  const boundary = bubble.boundary && !isActive ? ` [${bubble.boundary}]` : '';
  const fork = bubble.fork ? ` ${symbols.fork} ${bubble.fork}` : '';
  const sides = (bubble.sides || []).map((side) => ` ${symbols.side} ${side}`).join('');
  return `${arrow} ${number} ${symbol} ${state} ${bubble.title}${mark}${fork}${sides}${boundary}`;
}

/** The lines under a bubble, in the order they print: owner, why, the human's words, the prediction, the hints, the findings. */
function detailLines(bubble: Bubble, showsOwner: boolean): string[] {
  const lines: string[] = [];
  if (showsOwner) lines.push(bubble.owner === 'user+agent' ? 'owner: human + agent' : 'owner: human');
  if (bubble.why) lines.push(`why: ${bubble.why}`);
  if (bubble.answer) lines.push(`human: ${bubble.answer}`);
  if (bubble.prediction) lines.push(`prediction: ${bubble.prediction}`);
  (bubble.hints || []).forEach((hint, n) => lines.push(`↳ ${n + 1} ${hint}`));
  (bubble.findings || []).forEach((finding, n) => lines.push(`found ${n + 1}: ${finding}`));
  return lines;
}

/** Whether a bubble has notes: every detail line but the owner, which the symbol already shows. */
export function hasNotes(bubble: Bubble): boolean {
  return detailLines(bubble, false).length > 0;
}

/** Render the bubbles of one track as a numbered listing, so each has an address.
 *  `showsNotes` picks the bubbles whose detail lines print; without it, all of them do. */
export function renderBubbleList(track: Track, opts?: RenderOpts, showsNotes: (bubble: Bubble) => boolean = () => true): string {
  const symbols = symbolsFor(opts);
  const active = track.closed || track.draft ? -1 : activeIndex(track); // a draft is a proposal: nothing is active yet
  const hybrid = ownershipOf(track) === 'hybrid'; // on a user track every bubble is the human's, so no line says it
  const lines: string[] = [];
  (track.bubbles || []).forEach((bubble, index) => {
    const human = bubbleAssignedToHuman(track, bubble);
    lines.push(headLine(bubble, index + 1, index === active, human, symbols));
    if (!showsNotes(bubble)) return;
    for (const detail of detailLines(bubble, human && hybrid)) lines.push(DETAIL_INDENT + detail);
  });
  return lines.join('\n');
}
