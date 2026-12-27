// What `show` and every mutation print: the track line, the goal, the active bubble's boundary, the ownership (unless it is the agent's; and guards on switch, guard or a draft), the listing, the handoff note or closed line, the draft notice, the fog warning, the choice of an owner, or the notice on the human's or a shared bubble.
// After a mutation the listing is short: the notes of untouched bubbles are already in the chat, so one line names `show` instead.

import * as path from 'node:path';
import { CommunicationService } from '../communication-service/index.js';
import { writeExtensionMessages, type ExtensionResults } from '../extensions/index.js';
import * as lib from '../index.js';
import { shouldSuggestGit } from '../git/identity.js';
import * as links from '../links/index.js';

interface PrintOpts extends lib.RenderOpts {
  starting?: boolean; // creating, approving or resuming a track
  humanLedHandover?: boolean; // done supplies the instructions after the ownership notice
}

/** A track as it stood before a command: what the short listing compares with to find what changed. */
export interface TrackSnapshot {
  bubbles: Set<string>;
  handoff: string | undefined;
}

const BOUNDARY_SYMBOL = { unicode: '▣', ascii: '%' };

/** Each operation gets a fresh writer, including consecutive commands in the demo. */
export function renderExtensionMessages(results: ExtensionResults): string {
  const messages = new CommunicationService();
  writeExtensionMessages(results, messages);
  return messages.render();
}

/** Keep any follow-up on the next line, then leave a blank line before the track. */
export function printMessage(message: string, followUp?: string): void {
  console.log(followUp ? `${message}\n${followUp}` : message);
  console.log('');
}

export function printTrackLine(line: string, layout: 'standalone' | 'heading'): void {
  console.log(line);
  if (layout === 'standalone') console.log('');
}

/** A bubble's boundary on a line of its own, or nothing when it has none. With a position it says whose it is. */
export function printBoundary(bubble: lib.Bubble, opts?: lib.RenderOpts, position?: number): void {
  if (!bubble.boundary) return;
  const symbol = lib.symbolsFor(opts) === lib.SYMBOLS.ascii ? BOUNDARY_SYMBOL.ascii : BOUNDARY_SYMBOL.unicode;
  console.log(`${symbol} boundary${position ? ` (bubble ${position})` : ''}: ${bubble.boundary}`);
}

/** A bubble's hints, numbered, and its boundary, as the workflows print them with the bubble's context. */
export function printHints(bubble: lib.Bubble, opts?: lib.RenderOpts): void {
  (bubble.hints || []).forEach((hint, index) => console.log(`↳ ${index + 1} ${hint}`));
  printBoundary(bubble, opts);
}

/** The track's guards, numbered; nothing when it has none. */
export function printGuards(track: lib.Track, opts?: lib.RenderOpts): void {
  if (!track.guards || !track.guards.length) return;
  console.log(`${lib.symbolsFor(opts).guard} guards (before you act):`);
  track.guards.forEach((g, i) => console.log(`    ${i + 1}  ${g}`));
}

/** What the agent does next at the active fog, bubble n: the same stages, in the same order, as the fog gate's message. */
function fogNextStep(fog: lib.Bubble, n: number): string {
  switch (lib.fogStage(fog)) {
    case 'predicted':
      return `the agent's prediction "${fog.prediction}" waits for the human: accept it with fill, or rewrite it with fill N <title>.`;
    case 'predict':
      return `it waits for your prediction. Run predict ${n}, follow the printed workflow once, then show the human your proposal and wait.`;
    case 'research':
      return `it waits for your research. Run research ${n}, show the human the findings, then ask for a reply again.`;
    case 'researched':
      return (
        `its research is finished. Show the human the findings and ask for a reply: their idea (fill), what they know so far (answer), ` +
        `or next ${n} predict. Don't research again unless they ask.`
      );
    case 'answered':
      // a rough idea: the human's words are the start, and the agent works them out with the human before it predicts
      return 'the human said what they know so far. Read the code, ask them a few questions one at a time, then store your proposal: predict N <title>.';
    case 'unplanned':
      return `the human plans it. Ask them for their idea (fill) or what they know so far (answer), or mark what it waits for: ${lib.MARKS.map((mark) => `next N ${mark}`).join(', ')}.`;
  }
}

/** What a bubble says, as one string. Its state is left out (the head line shows it), and so is its id (an old track gets it late). */
function bubbleContent(bubble: lib.Bubble): string {
  return JSON.stringify({ ...bubble, state: undefined, id: undefined });
}

/** Remember a track before a command changes it. */
export function snapshotTrack(track: lib.Track): TrackSnapshot {
  return { bubbles: new Set(track.bubbles.map(bubbleContent)), handoff: track.handoff?.note };
}

/** The line that stands for the notes a short listing left out, or nothing when it left out none. */
function leftOutLine(bubbleCount: number, handoff: boolean): string | undefined {
  const parts: string[] = [];
  if (bubbleCount) parts.push(`the notes of ${bubbleCount} other bubble${bubbleCount === 1 ? '' : 's'}`);
  if (handoff) parts.push('the handoff note');
  return parts.length ? `unchanged, not printed: ${parts.join(' and ')} — show prints everything` : undefined;
}

/**
 * Print the track saved at `file`; returns 3 when the active bubble is fog (the human has to plan it), else 0.
 * An active bubble that is the human's to do gets a notice and still returns 0: nothing is missing, the agent just keeps off.
 * Guards print only with `guards` (switch and the guard command); otherwise `guard show` lists them.
 * With `before` (after a mutation) the listing is short: notes only for the active bubble and the changed ones, the
 * handoff note only when it changed. A draft is always printed in full.
 * A draft prints as the proposal: always with its guards, nothing active, a draft notice, and 0.
 */
export function printTrack(file: string, track: lib.Track, opts?: PrintOpts, guards = false, before?: TrackSnapshot): number {
  printTrackLine(lib.render(track, opts), 'heading');
  const { fork, side } = lib.SYMBOLS.unicode;
  if (track.parent) console.log(`${fork} fork of ${links.linkLabel(file, track.parent)} in ${track.parent.track}`);
  if (track.origin) console.log(`${side} diverged from ${links.linkLabel(file, track.origin)} in ${track.origin.track}`);
  if (track.goal) console.log(`${lib.symbolsFor(opts).goal} goal: ${track.goal}`);
  const current = track.closed || track.draft ? null : lib.activeBubble(track); // the list prints the others' boundaries
  if (current) printBoundary(current, opts, lib.activeIndex(track) + 1);
  if (track.ownership) console.log(`${lib.symbolsFor(opts).owner} ${lib.describeOwnership(track)}`);
  if (guards || track.draft) printGuards(track, opts); // a draft is the proposal: its guards are part of it
  if (opts?.starting && shouldSuggestGit(track, path.dirname(file))) {
    console.log('Git detected. Run "bubble git enable" to give bubbles on this track stable UUIDs.');
  }
  console.log('');
  const short = track.draft ? undefined : before;
  const showsNotes = (bubble: lib.Bubble) => !short || bubble === current || !short.bubbles.has(bubbleContent(bubble));
  const showsHandoff = !short || track.handoff?.note !== short.handoff;
  console.log(lib.renderBubbleList(track, opts, showsNotes));
  const leftOut = leftOutLine(
    track.bubbles.filter((bubble) => !showsNotes(bubble) && lib.hasNotes(bubble)).length,
    !showsHandoff && !track.closed && Boolean(track.handoff?.note),
  );
  if (leftOut) {
    console.log('');
    console.log(leftOut);
  }
  if (track.closed) {
    console.log('');
    console.log(`${lib.SYMBOLS.unicode.lock} closed ${track.closed.at} — read-only; fork, diverge or switch to keep working`);
    return 0; // archived: nothing is active, so fog here never needs the human
  }
  if (showsHandoff && track.handoff && track.handoff.note) {
    console.log('');
    console.log(`✎ handoff (${track.handoff.at}): ${track.handoff.note}`);
  }
  if (track.draft) {
    console.log('');
    console.log(`${lib.symbolsFor(opts).draft} draft — a proposal, not a track yet: project edits are blocked and done refuses. Change it with the human; on their go, run: approve`);
    return 0; // nothing is active on a draft, so its fog doesn't stop anything yet
  }
  const active = lib.activeBubble(track);
  if (active && active.state === 'fog') {
    console.log('');
    console.log(`⚠ "${active.title}" is fog — ${fogNextStep(active, lib.activeIndex(track) + 1)}`);
    return 3;
  }
  const reviewParent = active?.fork && lib.isTrackHybrid(track);
  if (active && lib.waitsForOwner(track, active)) {
    console.log('');
    console.log(`${lib.symbolsFor(opts).active} "${active.title}" has no owner yet — don't start. Ask the human how to work on it, unless they said so already, and store their answer:`);
    lib.ownerChoices(lib.activeIndex(track) + 1).forEach((choice, index) => console.log(`  ${index + 1}. ${choice}`));
  }
  if (active && lib.isPairBubble(track, active)) {
    console.log('');
    console.log(`${lib.symbolsFor(opts).humanActive} "${active.title}" is shared: the human drives — do only the parts they give you`);
  }
  if (active && lib.bubbleAssignedToHuman(track, active)) {
    console.log('');
    const notice = `${lib.symbolsFor(opts).humanActive} "${active.title}" is the human's to do`;
    console.log(opts?.humanLedHandover || reviewParent ? notice : `${notice} — don't do its work yourself. Hint from the project: where it stands (its exact place), the steps, what to check. Once they say it's done, check it, then run done.`);
  }
  if (reviewParent) {
    console.log('');
    console.log(`Review this parent separately once ${active.fork} has finished. Wait for explicit human acceptance before done.`);
  }
  return 0;
}
