// The predict command: prints the predict workflow and one fog bubble's whole context (the track's goal and
// guards, the fog's reason and the human's words, its neighbours) for the agent to run once. It changes
// nothing itself: the agent proposes the bubble, and only the human's approval turns the fog into a todo.

import * as lib from '../index.js';
import { isAddr, type Ctx } from './args.js';
import { currentTrack } from './bubbles.js';
import { printContext } from './research.js';

/** The workflow for fog bubble n: propose what it is, and leave the decision to the human. */
const WORKFLOW = (n: number) => [
  `  1. Scope: fog #${n} only, inside the goal and guards below. Its why and the human's words are where you start.`,
  '  2. Read: the whole track (show), and the code in reach: what the bubbles before it built, and what the',
  '     bubbles after it need.',
  '  3. Propose: a title (2–4 words), a hint that says what the bubble does, and its [Boundary: …].',
  '  4. Show the three to the human as a proposal. Run neither fill nor hint yourself.',
];

const STOP = (n: number) =>
  `⏸ stop — show the proposal to the human and wait. The fog becomes todo only when the human approves or rewrites it: then fill ${n} <title> and hint ${n} <text>.`;

/** Run the predict command; returns an exit code, or undefined if `cmd` isn't it. */
export function runPredictCommand(cmd: string, args: string[], { dir, renderOpts }: Ctx): number | undefined {
  if (cmd !== 'predict') return undefined;
  const found = currentTrack(dir);
  const index = lib.resolve(found.track, isAddr(args[0]) ? args.shift() : undefined);
  const bubble = found.track.bubbles[index];
  if (bubble.state !== 'fog') throw new Error(`"${bubble.title}" isn't fog — only fog is predicted; fog it first: fog N`);
  console.log(`predict #${index + 1} "${bubble.title}" — run this once; you propose the bubble, the human decides`);
  if (args.length) console.log(`the human adds: ${args.join(' ')}`);
  console.log('');
  for (const line of WORKFLOW(index + 1)) console.log(line);
  console.log('');
  printContext(found, index, renderOpts);
  console.log('');
  console.log(STOP(index + 1));
  return 0;
}
