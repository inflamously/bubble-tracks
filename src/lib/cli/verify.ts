// The verify command: prints the verify workflow and the whole current track (line, goal, guards, every
// bubble with its hints) for a subagent with no chat context to read once and report the plan's gaps.
// It changes nothing itself; each gap comes back as a proposed command for the human to approve.

import type { Ctx } from './args.js';
import { activeTrack } from './bubbles.js';
import { printTrack } from './print.js';
import { ErrorsWorkflow } from '../errors/workflow.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';

/** The workflow: read the track as the builder will, report gaps (a split and a missing structure too), propose and never apply. */
const WORKFLOW = `\
  1. Hand over: start one subagent and give it this whole output, and nothing from the chat. If you
     can't start one, read the track below as if you had never seen the chat.
  2. Read: the goal, the guards and every bubble with its hints and its boundary. The boundary stands in
     brackets after the title, the active bubble's under the goal. This is all the builder will have.
  3. Report gaps, one line each, with the bubble number and the reason:
     - a vague boundary: a todo bubble with no boundary, or one that names no place to point at
     - a missing guard: something the goal or a hint rules out that no guard says
     - a bubble to split: more than a human can judge in one review. One sign is enough:
         · several jobs: the hints ask for more than one result
         · a wide boundary: more than about five places, or one place that holds many (a whole folder)
         · mixed kinds of work: such as building a thing and writing about it
     - no structure named: no hint says which format and ruleset the result follows (a file
       shape, a template, a page's sections), so nothing keeps the result easy to read
     - a hint that needs the chat: a word, a name or a decision the track doesn't explain
     These hold for any kind of work, not only code: a text, a page or a process splits the same way.
  4. Propose, don't apply: with each gap, the commands that close it. Change nothing.
     - a split: hint N M … --force and a narrower boundary N … --force for the first part, then insert at
       N+1 <title>, hint N+1 … and boundary N+1 … for the next part. The track stays linear: a split adds bubbles, never nesting.
     - a structure: hint N … that names the format and the ruleset
     - a boundary: boundary N <places>, with --force when it replaces one
     - the rest: hint N … or guard …
     Fog is no gap: it is unclear on purpose, and the human fills it.
  5. No gaps is an answer too: say so in one line.`;

const STOP =
  '⏸ stop — show the gaps to the human as proposed changes and wait. They approve each one. Verify runs again only when the human asks.';

/**
 * Print the verification workflow and the full plan, including guards.
 *
 * @param cmd `verify` to handle this request.
 * @param args Must be empty. Verification always covers the current track.
 * @param ctx Project directory and display settings for the plan.
 * @returns The command exit code, or `undefined` to let the next handler try.
 */
export function runVerifyCommand(cmd: string, args: string[], { dir, renderOpts }: Ctx): number | undefined {
  if (cmd !== 'verify') return undefined;
  if (args.length) {
    MessageWriterService.throwError(ErrorsWorkflow.ERROR_VERIFY_USAGE);
  }
  const { file, name, track } = activeTrack(dir);
  if (track.closed) {
    MessageWriterService.throwError(ErrorsWorkflow.ERROR_VERIFY_CLOSED(name));
  }
  if (!track.bubbles.length) {
    MessageWriterService.throwError(ErrorsWorkflow.ERROR_VERIFY_EMPTY(name));
  }
  console.log(`verify "${name}" — run this once, without the chat's context; it only proposes`);
  console.log('');
  console.log(WORKFLOW);
  console.log('');
  console.log(`── context: track "${name}"${track.title ? ` — ${track.title}` : ''} ──`);
  printTrack(file, track, renderOpts, true); // with the guards; its fog exit code is show's business
  console.log('');
  console.log(STOP);
  return 0;
}
