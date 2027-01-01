// What `show` and every mutation print: the track line, the goal, the active bubble's boundary, the ownership (unless it is the agent's; and guards on switch, guard or a draft), the listing, the handoff note or closed line, the draft notice, the fog warning, the choice of an owner, or the notice on the human's or a shared bubble.
// After a mutation the listing is short: the notes of untouched bubbles are already in the chat, so one line names `show` instead.

import * as path from 'node:path';
import * as lib from '../index.js';
import { shouldSuggestGit } from '../extensions/git/identity.js';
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

/**
 * Print the command result and leave a blank row before the track.
 *
 * @param message Main confirmation from the operation.
 * @param followUp Optional additional lines, such as linked track changes or extension replies.
 */
export function printMessage(message: string, followUp?: string): void {
  console.log(followUp ? `${message}\n${followUp}` : message);
  console.log('');
}

/**
 * Print the compact track line.
 *
 * @param line Already rendered text, including any terminal colors.
 * @param layout Use `standalone` for a trailing blank row or `heading` before track details.
 */
export function printTrackLine(line: string, layout: 'standalone' | 'heading'): void {
  console.log(line);
  if (layout === 'standalone') console.log('');
}

/**
 * Print a boundary only when the bubble has one.
 *
 * @param bubble Bubble supplying the boundary text.
 * @param opts Display settings for the boundary symbol.
 * @param position Optional one-based position to identify the bubble outside its own listing.
 */
export function printBoundary(bubble: lib.Bubble, opts?: lib.RenderOpts, position?: number): void {
  if (!bubble.boundary) return;
  const symbol = lib.symbolsFor(opts) === lib.SYMBOLS.ascii ? BOUNDARY_SYMBOL.ascii : BOUNDARY_SYMBOL.unicode;
  console.log(`${symbol} boundary${position ? ` (bubble ${position})` : ''}: ${bubble.boundary}`);
}

/**
 * Print the current numbered bubble notes followed by the boundary.
 *
 * @param bubble Bubble supplying the notes in display order.
 * @param opts Display settings passed on to the boundary printer.
 */
export function printHints(bubble: lib.Bubble, opts?: lib.RenderOpts): void {
  (bubble.hints || []).forEach((hint, index) => console.log(`↳ ${index + 1} ${hint}`));
  printBoundary(bubble, opts);
}

/**
 * Print a numbered list of rules before work begins.
 *
 * @param track Track supplying the rules. An empty list produces no output.
 * @param opts Display settings for the guard symbol.
 */
export function printGuards(track: lib.Track, opts?: lib.RenderOpts): void {
  if (!track.guards || !track.guards.length) return;
  console.log(`${lib.symbolsFor(opts).guard} guards (before you act):`);
  track.guards.forEach((g, i) => console.log(`    ${i + 1}  ${g}`));
}

/** What the agent does next at the active fog, bubble n: the same stages, in the same order, as the fog gate's message. */
function fogNextStep(fog: lib.Bubble, n: number): string {
  switch (lib.ops.fogStage(fog)) {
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
 * Print the track and any instructions for its active bubble.
 *
 * @param file Track file used to resolve links and detect the project's Git repository.
 * @param track State to display. Drafts always show the complete proposal. Closed tracks have no active bubble.
 * @param opts Rendering preferences and flags for starting a track or handing over after completion.
 * @param guards Include the guard list even outside a draft, for example on resume.
 * @param before Pre-edit snapshot. When supplied, show notes for active or changed bubbles and omit an unchanged handoff.
 * @returns 3 only for active fog. Drafts, closed tracks and bubbles waiting for an owner return 0.
 */
export function printTrack(file: string, track: lib.Track, opts?: PrintOpts, guards = false, before?: TrackSnapshot): number {
  printTrackLine(lib.render(track, opts), 'heading');
  const { fork, side } = lib.SYMBOLS.unicode;
  if (track.parent) console.log(`${fork} fork of ${links.linkLabel(file, track.parent)} in ${track.parent.track}`);
  if (track.origin) console.log(`${side} diverged from ${links.linkLabel(file, track.origin)} in ${track.origin.track}`);
  if (track.goal) console.log(`${lib.symbolsFor(opts).goal} goal: ${track.goal}`);
  const current = track.closed || track.draft ? null : lib.activeBubble(track); // the list prints the others' boundaries
  if (current) printBoundary(current, opts, lib.activeIndex(track) + 1);
  if (track.ownership) console.log(`${lib.symbolsFor(opts).owner} ${lib.ops.describeOwnership(track)}`);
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
    lib.ops.ownerChoices(lib.activeIndex(track) + 1).forEach((choice, index) => console.log(`  ${index + 1}. ${choice}`));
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
