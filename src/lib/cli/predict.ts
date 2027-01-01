// The predict command: prints the predict workflow and one fog bubble's whole context (the track's goal and
// guards, the fog's reason and the human's words, its neighbours) for the agent to run once. It changes
// nothing itself: the agent proposes the bubble, and only the human's approval turns the fog into a todo.

import * as lib from '../index.js';
import * as store from '../store.js';
import { isAddr, type Ctx } from './args.js';
import { activeTrack } from './bubbles.js';
import { printContext } from './research.js';
import { ErrorsFog } from '../errors/fog.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';

/** The workflow for fog bubble n: propose what it is, store the proposal on the fog, and leave the decision to the human. */
const WORKFLOW = (n: number) => `\
  1. Scope: fog #${n} only, inside the goal and guards below. Its why and the human's words are where you start.
  2. Read: the whole track (show), and the code in reach: what the bubbles before it built, and what the
     bubbles after it need.
  3. Propose a title (${lib.TITLE_GUIDANCE}), a hint that says what the bubble does,
     and a boundary naming the places its work may touch.
  4. Store it: predict ${n} <title>, then hint ${n} <text> and boundary ${n} <places>. Never run fill
     yourself.
  5. Show the proposal to the human and wait.`;

const STOP = (n: number) =>
  `⏸ stop — the proposal waits on the fog. The fog becomes todo only when the human approves or rewrites it: then fill ${n} <title>, and if they changed, hint ${n} M <text> --force or boundary ${n} <places> --force.`;

/**
 * Print the prediction workflow or save a proposed title, leaving the bubble in fog.
 *
 * @param cmd `predict` to handle this request.
 * @param args Optional one-based position followed by the proposed title. Consumes the position. Omit the title for the workflow.
 * @param ctx Project directory and display settings for the fog context.
 * @returns The command exit code, or `undefined` to let the next handler try.
 */
export function runPredictCommand(cmd: string, args: string[], { dir, renderOpts }: Ctx): number | undefined {
  if (cmd !== 'predict') return undefined;
  const found = activeTrack(dir);
  const target = lib.resolveBubble(found.track, isAddr(args[0]) ? args.shift() : undefined);
  const { index, bubble } = target;
  if (bubble.state !== 'fog') {
    MessageWriterService.throwError(ErrorsFog.ERROR_PREDICTION_REQUIRES_FOG(bubble.title));
  }
  if (args.length) {
    const message = lib.ops.setPrediction(found.track, index + 1, args.join(' '));
    store.saveTrack(found.file, found.track, found.contents);
    console.log(message);
    return 0;
  }
  console.log(`predict #${index + 1} "${bubble.title}" — run this once; you propose the bubble, the human decides`);
  console.log('');
  console.log(WORKFLOW(index + 1));
  if (bubble.answer) console.log('  Rough idea: the human said what they know so far (below). Ask them a few questions, one at a time, before step 3.');
  console.log('');
  printContext(found, target, renderOpts);
  console.log('');
  console.log(STOP(index + 1));
  return 0;
}
