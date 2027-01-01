// The review command: prints the review workflow and the active bubble's context (the track's goal and
// guards, the bubble with its hints, the bubble after it) for the agent to run once, when the bubble's work
// is finished and before done. It changes nothing itself; the human's yes to the review is what pops the bubble.

import * as lib from '../index.js';
import { parentReviewAfterFork } from '../links/index.js';
import type { Ctx } from './args.js';
import { activeTrack } from './bubbles.js';
import { bubbleUsageWarning } from './bubble-usage/index.js';
import { printContext } from './research.js';
import { ErrorsWorkflow } from '../errors/workflow.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';

/** The workflow: show the human the result in five parts, in words about the work and not about the track. */
const WORKFLOW = `\
  1. The result, first, as a headline: a few words that say what exists now ("Created
     templates/welcome.md"). Not the bubble's title or its number.
  2. What it gives them: one sentence on what the human can do or rely on now that they could not before.
     It ties the result to the track's goal.
  3. The result, shrunk: a small version of the work itself, so they can judge it without opening it: its
     outline, the key lines, a size, what is missing. Its last line says how you checked it: the command
     and its result, what you inspected and what you saw, or "not run" and what stays unchecked. Not a
     retelling, not a list of what you did. Six lines at most, the check included. This holds for any
     work: a text, a sheet, a decision, code.
  4. One question about their use case: is this what they want? Four options at most: a plain Yes; one or
     two things only they can settle (a choice you made that they did not ask for, with the simpler way
     next to it; an edge case you did not cover; a part you left out; a doubt about what they meant);
     last, "Unsure: ask me about it".
  5. What a yes leads to, last: one plain line on the work that comes after (below).
  Talk about the work, not the track: no "bubble", "pop", "done" or bubble numbers in the review. Add no
  other part: no summary, no "still open" list. Only the offer of a fresh chat may follow, in one line.`;

const STOP =
  "⏸ stop — show the review to the human and wait. Only a yes on its own runs done; then go on with the next step. Anything else: don't run done.";

/** Who does the next bubble, as the end of its line; nothing when it is the agent's. */
function describeWhose(track: lib.Track, following: lib.Bubble): string {
  if (lib.waitsForOwner(track, following)) {
    return ' — nobody has chosen who does it: ask the human';
  }
  if (lib.isPairBubble(track, following)) {
    return ' — shared: the human drives';
  }
  return lib.bubbleAssignedToHuman(track, following) ? " — the human's to do" : '';
}

/** What a yes leads to: the bubble after the active one with its boundary and hints, or the end of the track. */
function describeWhatFollows(file: string, track: lib.Track, { index, bubble }: lib.ResolvedBubble): string {
  const pending = parentReviewAfterFork(file, track, bubble);
  if (pending) return `after a yes: ${pending}`;
  const following = track.bubbles[index + 1];
  if (!following) return 'after a yes: nothing follows — this finishes the plan';
  if (following.state === 'fog') return `after a yes: an unplanned step, the human plans it${following.why ? ` (why: ${following.why})` : ''}`;
  const places = following.boundary ? ` [${following.boundary}]` : '';
  const hints = (following.hints || []).map((hint, index) => `\n↳ ${index + 1} ${hint}`).join('');
  return `after a yes: "${following.title}"${places}${describeWhose(track, following)}${hints}`;
}

/**
 * Print the review workflow for the active planned bubble without advancing the track.
 *
 * @param cmd `review` to handle this request.
 * @param args Must be empty. Review always targets the active bubble.
 * @param ctx Project directory and display settings for the review context.
 * @returns The command exit code, or `undefined` to let the next handler try.
 */
export function runReviewCommand(cmd: string, args: string[], { dir, renderOpts }: Ctx): number | undefined {
  if (cmd !== 'review') return undefined;
  if (args.length) {
    MessageWriterService.throwError(ErrorsWorkflow.ERROR_REVIEW_USAGE);
  }
  const found = activeTrack(dir);
  const { name, track } = found;
  if (track.closed) {
    MessageWriterService.throwError(ErrorsWorkflow.ERROR_REVIEW_CLOSED(name));
  }
  if (track.draft) {
    MessageWriterService.throwError(ErrorsWorkflow.ERROR_REVIEW_DRAFT(name));
  }
  const activeIndex = lib.activeIndex(track);
  const active = track.bubbles[activeIndex];
  if (!active) {
    MessageWriterService.throwError(ErrorsWorkflow.ERROR_REVIEW_NO_ACTIVE_BUBBLE(name));
  }
  if (active.state === 'fog') {
    MessageWriterService.throwError(ErrorsWorkflow.ERROR_REVIEW_FOG(activeIndex + 1));
  }
  console.log(`review #${activeIndex + 1} "${active.title}" — run this once, when its work is finished and before done`);
  console.log('');
  console.log(WORKFLOW);
  console.log('');
  const target = { index: activeIndex, bubble: active };
  printContext(found, target, renderOpts);
  const warning = lib.ops.missingBoundaryWarning(track, [activeIndex + 1]);
  if (warning) console.log(warning);
  console.log(describeWhatFollows(found.file, track, target));
  console.log('');
  const usageWarning = bubbleUsageWarning(name, 'review');
  if (usageWarning) console.log(usageWarning);
  console.log(STOP);
  return 0;
}
