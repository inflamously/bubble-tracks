// The research command: prints the research workflow and one bubble's whole context (the track's goal and
// guards, the bubble's hints, boundary, fog trail and findings, its neighbours) for the agent, or its subagents, to run
// once. It changes nothing itself; what the research finds goes on the bubble with finding N <text>.

import * as lib from '../index.js';
import type * as store from '../store.js';
import { isAddr, type Ctx } from './args.js';
import { activeTrack } from './bubbles.js';
import { printGuards, printHints } from './print.js';
import { ErrorsWorkflow } from '../errors/workflow.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';

/** The workflow for bubble n: extend the human's intent, never overrule it. */
const WORKFLOW = (n: number) => `\
  1. Scope: bubble #${n} only, inside the goal and guards below. Its title, hints and fog stay the human's.
  2. Questions: name the 2–3 things this bubble leaves open, the human's words first. If you can start
     subagents, give each one question and the context below, not the whole chat.
  3. Look: the codebase, its docs, the web. Bring back at least 2–3 guides or tips, each saying what it
     means for this bubble and where it comes from.
  4. Note each one: finding ${n} <tip — source>. Findings stay on the bubble, for whoever builds it.
  5. Propose, don't apply: a missing step of this bubble → insert at ${n + 1} <title>; another direction →
     fork or diverge; a finding that goes against what the human asked → ask them. On fog, findings help
     the human classify and fill it; never fill it yourself.`;

const STOP =
  '⏸ stop — show the findings and proposals to the human and wait. Research runs again only when the human asks.';

/**
 * Print a bubble's goal, guards, notes, findings and neighbours for a workflow.
 *
 * @param found Loaded track and its name.
 * @param target Bubble and zero-based index from `resolveBubble`. Output positions start at 1.
 * @param opts Display preferences shared with the CLI.
 */
export function printContext(
  { name, track }: store.Found & { track: lib.Track },
  { index: i, bubble: b }: lib.ResolvedBubble,
  opts: lib.RenderOpts,
): void {
  const title = track.title ? ` — ${track.title}` : '';
  const active = i === lib.activeIndex(track) ? ', active' : '';
  const mark = lib.markOf(b);
  console.log(`── context: bubble #${i + 1} on track "${name}"${title} ──`);
  if (track.goal) console.log(`${lib.symbolsFor(opts).goal} goal: ${track.goal}`);
  printGuards(track, opts);
  console.log(`#${i + 1} "${b.title}" (${b.state}${active}${mark ? `, ${mark}` : ''})`);
  if (b.why) console.log(`why: ${b.why}`);
  if (b.answer) console.log(`human: ${b.answer}`);
  printHints(b, opts);
  (b.findings || []).forEach((f, n) => console.log(`found ${n + 1}: ${f}`));
  const prev = track.bubbles[i - 1];
  const next = track.bubbles[i + 1];
  if (prev) console.log(`before: #${i} "${prev.title}" (${prev.state})`);
  if (next) console.log(`after: #${i + 2} "${next.title}" (${next.state})`);
}

/**
 * Print the research workflow for a selected bubble without saving findings.
 *
 * @param cmd `research` to handle this request.
 * @param args Optional one-based position followed by focus words. Consumes the position or uses the active bubble.
 * @param ctx Project directory and display settings for the research context.
 * @returns The command exit code, or `undefined` to let the next handler try.
 */
export function runResearchCommand(cmd: string, args: string[], { dir, renderOpts }: Ctx): number | undefined {
  if (cmd !== 'research') return undefined;
  const found = activeTrack(dir);
  if (found.track.closed) {
    MessageWriterService.throwError(ErrorsWorkflow.ERROR_RESEARCH_CLOSED(found.name));
  }
  const target = lib.resolveBubble(found.track, isAddr(args[0]) ? args.shift() : undefined);
  const position = target.index + 1;
  console.log(`research #${position} "${target.bubble.title}" — run this once; extend the human's intent, never overrule it`);
  if (args.length) console.log(`the human adds: ${args.join(' ')}`);
  console.log('');
  console.log(WORKFLOW(position));
  console.log('');
  printContext(found, target, renderOpts);
  console.log('');
  console.log(STOP);
  return 0;
}
