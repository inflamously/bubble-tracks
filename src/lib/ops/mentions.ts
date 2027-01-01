// Mentions of other bubbles in the notes ("bubble 4", "bubbles 2 and 3"): kept in step when insert, move or remove shift positions.

import type { Bubble, Track } from '../model.js';

/** Where a mentioned bubble is after the shift: its new position, or words for one that left the track. */
export type PlaceOf = (bubble: Bubble) => number | string;

/** The bubble's notes that can mention another bubble; its hints and findings, and the track's guards and handoff note can too. */
const NOTE_FIELDS = ['why', 'answer', 'prediction', 'boundary'] as const;

const NUMBER = '\\d+';
/** A range as the CLI and people write it: "2:4", "2-4", "2–4". */
const RANGE_SEPARATOR = '\\s*[:–-]\\s*';
/** A list, read only after the plural: "2, 3 and 5". After "bubble 4 and" a number may count something else. */
const LIST_SEPARATOR = '\\s*[,&+]\\s*|\\s*,?\\s+(?:and|or|to)\\s+';
/** "bubble 4", "bubble 2:4"; after "bubbles" a list too. Any case. */
const MENTION_RE = new RegExp(
  `\\b(?:bubble\\s+${NUMBER}(?:(?:${RANGE_SEPARATOR})${NUMBER})*|bubbles\\s+${NUMBER}(?:(?:${RANGE_SEPARATOR}|${LIST_SEPARATOR})${NUMBER})*)\\b`,
  'gi'
);

/**
 * Build a lookup for rewriting references after bubbles move.
 *
 * @param bubbles Final order, using the same bubble objects as before the edit.
 * @param gone Text to insert when a referenced bubble is absent from the final order.
 * @returns A lookup by object identity that yields a one-based position or the fallback text.
 */
export function placeAmong(bubbles: Bubble[], gone: (bubble: Bubble) => string): PlaceOf {
  return (bubble) => {
    const index = bubbles.indexOf(bubble);
    return index === -1 ? gone(bubble) : index + 1;
  };
}

/**
 * Rewrite numbered references such as `bubble 4` in place. Numbers outside the old order stay unchanged.
 *
 * @param before Order in which the references were originally written.
 * @param placeOf Lookup from the original bubble to its new one-based position or descriptive text.
 * @param bubbles Bubbles whose notes still use the old numbering, including copies moved between tracks.
 * @param track Also update this track's guards and handoff when supplied.
 * @returns The count of individual references changed.
 */
export function renumberMentions(before: Bubble[], placeOf: PlaceOf, bubbles: Bubble[], track?: Track): number {
  let changed = 0;
  const renumber = (digits: string): string => {
    const position = Number(digits);
    const mentioned = before[position - 1];
    const place = mentioned ? placeOf(mentioned) : position;
    if (place !== position) changed++;
    return String(place);
  };
  const rewrite = (text: string): string => text.replace(MENTION_RE, (mention) => mention.replace(/\d+/g, renumber));
  for (const bubble of bubbles) {
    for (const field of NOTE_FIELDS) {
      const text = bubble[field];
      if (text) bubble[field] = rewrite(text);
    }
    if (bubble.hints) bubble.hints = bubble.hints.map(rewrite);
    if (bubble.findings) bubble.findings = bubble.findings.map(rewrite);
  }
  if (track?.guards) track.guards = track.guards.map(rewrite);
  if (track?.handoff) track.handoff.note = rewrite(track.handoff.note);
  return changed;
}

/** The line insert, move and remove add to their message when mentions changed, or ''. */
export function mentionsNote(changed: number): string {
  return changed ? `\nupdated ${changed} "bubble N" mention${changed === 1 ? '' : 's'} in the notes` : '';
}
