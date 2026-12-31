// The fog lifecycle: turn bubbles into fog, say why, mark what they wait for, keep the human's words, fill them with their content.

import { markOf, normalizeMark, resolve, resolveBubble, resolveRange, startingOwner, type Addr, type Bubble, type Track } from '../model.js';
import { missingBoundaryWarning } from './boundary.js';
import { titleNote } from './rename.js';

/** Where a fog stands, which decides the agent's next step: see fogStage. */
export type FogStage = 'predicted' | 'predict' | 'research' | 'researched' | 'answered' | 'unplanned';

/**
 * Where a fog stands. `show` and the fog gate both read it, so they name the same next step. The first that fits wins:
 * a stored prediction, then the mark (research with findings is finished), then the human's words alone, then nothing yet.
 */
export function fogStage(bubble: Bubble): FogStage {
  if (bubble.prediction) return 'predicted';
  const mark = markOf(bubble);
  if (mark === 'research') return (bubble.findings || []).length ? 'researched' : 'research';
  if (mark) return 'predict';
  return bubble.answer ? 'answered' : 'unplanned';
}

/** Turn a bubble (or N:M range) into fog, and with a word say what it waits for. Done bubbles need `force`. A fog without a reason only warns: it is still made. */
export function fog(track: Track, spec: Addr, word?: string, { force = false }: { force?: boolean } = {}): string {
  const mark = normalizeMark(word);
  const [from, to] = spec === undefined ? [resolve(track), resolve(track)] : resolveRange(track, spec);
  const picked = track.bubbles.slice(from, to + 1);
  const finished = picked.filter((b) => b.state === 'done');
  if (finished.length && !force) {
    throw new Error(
      `${finished.map((b) => `"${b.title}"`).join(', ')} ${finished.length > 1 ? 'are' : 'is'} done — ` +
        'confirm with the human, then re-run with --force'
    );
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

/** Store what a fog waits for: predict or research. An old type word is read as its mark; kk and ku clear it. Fog only. */
export function setFogMark(track: Track, addr: Addr, word: string | undefined): string {
  if (!word) throw new Error('next needs a value');
  const mark = normalizeMark(word);
  const { bubble } = resolveBubble(track, addr);
  if (bubble.state !== 'fog') throw new Error(`"${bubble.title}" isn't fog — only fog waits for something; fog it first: fog N`);
  delete bubble.fogtype; // the mark replaces the old fogtype
  delete bubble.prediction; // a new reply: the old proposal is off the table
  if (!mark) {
    delete bubble.mark;
    return `"${bubble.title}" waits for the human`;
  }
  bubble.mark = mark;
  return `"${bubble.title}" waits for ${mark}`;
}

/** Store the agent's prediction for a fog bubble: its proposed title, kept on the fog until the human decides. Fog only. */
export function setPrediction(track: Track, addr: Addr, title: string): string {
  const { bubble: b } = resolveBubble(track, addr);
  if (b.state !== 'fog') throw new Error(`"${b.title}" isn't fog — only fog is predicted; fog it first: fog N`);
  b.prediction = title;
  return `predicted "${title}" for "${b.title}" — the human approves it or rewrites it${titleNote(title)}`;
}

/** A fog-only text field, set or cleared ("-" or empty). */
function setFogText(track: Track, addr: Addr, field: 'why' | 'answer', text: string, label: string): string {
  const { bubble: b } = resolveBubble(track, addr);
  if (b.state !== 'fog') throw new Error(`"${b.title}" isn't fog — use hint for a note on it`);
  if (!text || text === '-') {
    if (b[field] === undefined) return `no ${label} on "${b.title}" to clear`;
    delete b[field];
    return `cleared ${label} on "${b.title}"`;
  }
  b[field] = text;
  return `${label} on "${b.title}": ${text}`;
}

/** Why a fog bubble is unclear: one line, set when the fog is made. */
export function setWhy(track: Track, addr: Addr, text: string): string {
  return setFogText(track, addr, 'why', text, 'why');
}

/** The human's own words on a fog bubble that stays fog, kept as they said them. */
export function setAnswer(track: Track, addr: Addr, text: string): string {
  return setFogText(track, addr, 'answer', text, 'answer');
}

/** Fill a fog bubble: fog -> todo. With a title, that is the human's own content; bare, the stored prediction is accepted
 *  as the title. Either way the prediction is used up. `why` and `answer` stay, as the trail of how it was planned.
 *  A bubble without a boundary only warns: it is still filled. */
export function fill(track: Track, addr: Addr, title = ''): string {
  const { bubble: b, index } = resolveBubble(track, addr);
  if (b.state !== 'fog') throw new Error(`"${b.title}" isn't fog — use rename to change its title`);
  const accepted = !title;
  const chosen = title || b.prediction;
  if (!chosen) throw new Error('fill needs a title, or predict N <title> first');
  b.title = chosen;
  b.state = 'todo';
  b.owner ??= startingOwner(track); // an owner picked while it was fog stays
  delete b.prediction;
  const warning = missingBoundaryWarning(track, [index + 1]);
  const note = titleNote(b.title) + (warning && `\n${warning}`);
  return accepted ? `accepted the prediction "${b.title}"${note}` : `filled "${b.title}"${note}`;
}
