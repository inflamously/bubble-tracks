// The fog lifecycle: turn bubbles into fog, say why, mark what they wait for, keep the human's words, fill them with their content.

import { ErrorsFog } from '../errors/fog.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
import { markOf, normalizeMark, resolve, resolveBubble, resolveRange, startingOwner, type Addr, type Bubble, type Track } from '../model.js';
import { missingBoundaryWarning } from './boundary.js';
import { titleNote } from './rename.js';

/** Where a fog stands, which decides the agent's next step: see fogStage. */
export type FogStage = 'predicted' | 'predict' | 'research' | 'researched' | 'answered' | 'unplanned';

/**
 * Determine the next step shown by both `show` and the fog gate.
 *
 * @param bubble Fog bubble to inspect. The caller checks its state.
 * @returns Prediction first, then the mark (including completed research), then an answer or `unplanned`.
 */
export function fogStage(bubble: Bubble): FogStage {
  if (bubble.prediction) return 'predicted';
  const mark = markOf(bubble);
  if (mark === 'research') return (bubble.findings || []).length ? 'researched' : 'research';
  if (mark) return 'predict';
  return bubble.answer ? 'answered' : 'unplanned';
}

/**
 * Turn one or more bubbles into fog without changing their titles.
 *
 * @param track Track to update in place.
 * @param spec One-based position, inclusive range such as `2:4`, or `undefined` for the active bubble.
 * @param word `predict`, `research` or a legacy fog type. Omit to keep the current mark and prediction.
 *   Supplying a word clears any prediction.
 * @param options Set `force` to reopen completed bubbles after confirmation.
 * @returns The change message, including a reminder for any missing fog reasons.
 */
export function fog(track: Track, spec: Addr, word?: string, { force = false }: { force?: boolean } = {}): string {
  const mark = normalizeMark(word);
  const [from, to] = spec === undefined ? [resolve(track), resolve(track)] : resolveRange(track, spec);
  const picked = track.bubbles.slice(from, to + 1);
  const finished = picked.filter((b) => b.state === 'done');
  if (finished.length && !force) {
    MessageWriterService.throwError(ErrorsFog.ERROR_FOG_DONE_CONFIRM(finished));
  }
  for (const bubble of picked) {
    bubble.state = 'fog';
    if (word === undefined) continue; // fog alone: whatever the bubble waited for stays
    delete bubble.fogtype; // the mark replaces the old fogtype
    delete bubble.prediction; // a new reply: the old proposal is off the table
    if (mark) bubble.mark = mark;
    else delete bubble.mark; // an old word for the human's own reply: no mark
  }
  const single = picked.length === 1 ? picked[0] : undefined;
  const waits = mark ? ` and ${single ? 'waits' : 'wait'} for ${mark}` : '';
  const msg = (single ? `"${single.title}" is now fog` : `bubbles ${from + 1}–${to + 1} are now fog`) + waits;
  const unsaid = picked.map((b, i) => (b.why ? 0 : from + i + 1)).filter(Boolean);
  if (!unsaid.length) return msg;
  if (single) return `${msg} — no reason yet, say why it's unclear: why ${unsaid[0]} <text>`;
  return `${msg} — no reason yet on ${unsaid.join(', ')}, say why each is unclear: why N <text>`;
}

/**
 * Change what a fog bubble waits for and discard its previous prediction.
 *
 * @param track Track to update in place.
 * @param addr One-based fog position, or `undefined` for the active bubble.
 * @param word Required mark (`predict` or `research`) or legacy type. Legacy `kk` and `ku` clear the mark.
 * @returns A message naming who or what the bubble now waits for.
 */
export function setFogMark(track: Track, addr: Addr, word: string | undefined): string {
  if (!word) {
    MessageWriterService.throwError(ErrorsFog.ERROR_NEXT_VALUE_MISSING);
  }
  const mark = normalizeMark(word);
  const { bubble } = resolveBubble(track, addr);
  if (bubble.state !== 'fog') {
    MessageWriterService.throwError(ErrorsFog.ERROR_NEXT_REQUIRES_FOG(bubble.title));
  }
  delete bubble.fogtype; // the mark replaces the old fogtype
  delete bubble.prediction; // a new reply: the old proposal is off the table
  if (!mark) {
    delete bubble.mark;
    return `"${bubble.title}" waits for the human`;
  }
  bubble.mark = mark;
  return `"${bubble.title}" waits for ${mark}`;
}

/**
 * Store the agent's proposed title without filling the fog.
 *
 * @param track Track to update in place.
 * @param addr One-based fog position, or `undefined` for the active bubble.
 * @param title Proposal the human can accept with `fill` or replace with their own title.
 * @returns The proposal message with any title warning.
 */
export function setPrediction(track: Track, addr: Addr, title: string): string {
  const { bubble: b } = resolveBubble(track, addr);
  if (b.state !== 'fog') {
    MessageWriterService.throwError(ErrorsFog.ERROR_PREDICTION_REQUIRES_FOG(b.title));
  }
  b.prediction = title;
  return `predicted "${title}" for "${b.title}" — the human approves it or rewrites it${titleNote(title)}`;
}

/** A fog-only text field, set or cleared ("-" or empty). */
function setFogText(track: Track, addr: Addr, field: 'why' | 'answer', text: string, label: string): string {
  const { bubble: b } = resolveBubble(track, addr);
  if (b.state !== 'fog') {
    MessageWriterService.throwError(ErrorsFog.ERROR_NOTE_REQUIRES_FOG(b.title));
  }
  if (!text || text === '-') {
    if (b[field] === undefined) return `no ${label} on "${b.title}" to clear`;
    delete b[field];
    return `cleared ${label} on "${b.title}"`;
  }
  b[field] = text;
  return `${label} on "${b.title}": ${text}`;
}

/**
 * Record why a bubble is still fog. The reason survives a later `fill`.
 *
 * @param track Track to update in place.
 * @param addr One-based fog position, or `undefined` for the active bubble.
 * @param text Reason the plan is unclear. Use `-` or an empty string to clear it.
 * @returns A message describing the change to the reason.
 */
export function setWhy(track: Track, addr: Addr, text: string): string {
  return setFogText(track, addr, 'why', text, 'why');
}

/**
 * Keep the human's words on a fog bubble without planning it. The answer survives `fill`.
 *
 * @param track Track to update in place.
 * @param addr One-based fog position, or `undefined` for the active bubble.
 * @param text Verbatim reply. Use `-` or an empty string to clear it.
 * @returns A message describing the change to the answer.
 */
export function setAnswer(track: Track, addr: Addr, text: string): string {
  return setFogText(track, addr, 'answer', text, 'answer');
}

/**
 * Turn fog into a todo, consuming any prediction and keeping the reason, answer and chosen owner.
 *
 * @param track Track to update in place.
 * @param addr One-based fog position, or `undefined` for the active bubble.
 * @param title Human's title. Omit or pass an empty string to accept the stored prediction.
 * @returns A message saying which title was used, with any title or boundary warnings.
 * @throws If the bubble is already planned or neither title is available.
 */
export function fill(track: Track, addr: Addr, title = ''): string {
  const { bubble: b, index } = resolveBubble(track, addr);
  if (b.state !== 'fog') {
    MessageWriterService.throwError(ErrorsFog.ERROR_FILL_REQUIRES_FOG(b.title));
  }
  const accepted = !title;
  const chosen = title || b.prediction;
  if (!chosen) {
    MessageWriterService.throwError(ErrorsFog.ERROR_FILL_TITLE_MISSING);
  }
  b.title = chosen;
  b.state = 'todo';
  b.owner ??= startingOwner(track); // an owner picked while it was fog stays
  delete b.prediction;
  const warning = missingBoundaryWarning(track, [index + 1]);
  const note = titleNote(b.title) + (warning && `\n${warning}`);
  return accepted ? `accepted the prediction "${b.title}"${note}` : `filled "${b.title}"${note}`;
}
