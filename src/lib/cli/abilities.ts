// Ability commands: abilities lists them; bubble:<name> (or /bubble:<name>) prints that ability's
// workflow for the agent to run once, followed by its context: the active bubble or the whole track.

import * as path from 'node:path';
import * as lib from '../index.js';
import * as store from '../store.js';
import type { Ctx } from './args.js';
import { activeTrack } from './bubbles.js';
import { printHints, printTrack } from './print.js';
import { ErrorsAbilities } from '../errors/abilities.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';

const ABILITY_COMMAND_REGEX = /^\/?bubble:(?<name>.*)$/;

/** The footer: what "run once" means, for whichever agent reads the output. */
const ONE_OFF = (type: lib.AbilityType) =>
  `↺ one-off — run the workflow above once on this ${type}, then report back to the human. ` +
  'Change the track only through the CLI, and never fill fog yourself. Nothing stays attached: ' +
  'the ability runs again only when the human invokes it.';

/** One line per ability: name, type (or broken), project or user, description (or the problem). */
function printAbilities(dir: string): number {
  const entries = lib.listAbilities(dir);
  if (!entries.length) {
    console.log(`no abilities yet — add <name>.md to ${lib.abilityDirs(dir).join(' or ')}`);
    return 0;
  }
  const bubblesDir = store.findBubblesDir(dir);
  const projectDir = bubblesDir && path.join(bubblesDir, lib.ABILITY_DIR);
  for (const e of entries) {
    const from = projectDir && path.dirname(e.file) === projectDir ? 'project' : 'user';
    const kind = e.ability ? e.ability.type : 'broken';
    const text = e.ability ? e.ability.description : e.problem;
    console.log(`  ${e.name.padEnd(16)} ${kind.padEnd(7)} ${from.padEnd(8)} ${text}`);
  }
  console.log('');
  console.log('run one with: bubble:<name> [text]');
  return 0;
}

/** The ability's context, checked before anything prints: the current track, and for type: bubble its active bubble. */
function loadContext(ability: lib.Ability, dir: string) {
  const found = activeTrack(dir);
  if (ability.type === 'track') return { found };
  const { name, track } = found;
  const index = track.closed ? -1 : lib.activeIndex(track);
  const bubble = track.bubbles[index];
  if (!bubble) {
    MessageWriterService.throwError(ErrorsAbilities.ERROR_ABILITY_REQUIRES_BUBBLE(name, !!track.closed));
  }
  return { found, index, bubble };
}

/** Print the context: the active bubble (type: bubble) or the whole track (type: track). */
function printContext({ found, index, bubble: b }: ReturnType<typeof loadContext>, { renderOpts }: Ctx): void {
  const { file, name, track } = found;
  const title = track.title ? ` — ${track.title}` : '';
  if (!b) {
    console.log(`── context: track "${name}"${title} ──`);
    printTrack(file, track, renderOpts); // its fog exit code is show's business, not the ability's
    return;
  }
  console.log(`── context: active bubble on track "${name}"${title} ──`);
  const mark = lib.markOf(b);
  console.log(`#${index + 1} "${b.title}" (${b.state}${mark ? `, ${mark}` : ''})`);
  printHints(b, renderOpts);
  (b.findings || []).forEach((f, n) => console.log(`found ${n + 1}: ${f}`));
}

/**
 * List abilities or print one workflow with its track or bubble context.
 *
 * @param cmd `abilities` or `bubble:<name>`, optionally with a leading slash on the invocation.
 * @param args Extra words to include as human input when printing an ability.
 * @param ctx Project directory for lookup and display options for the selected context.
 * @returns The command exit code, or `undefined` to let the next handler try.
 */
export function runAbilityCommand(cmd: string, args: string[], ctx: Ctx): number | undefined {
  const { dir } = ctx;
  if (cmd === 'abilities') return printAbilities(dir);
  const name = ABILITY_COMMAND_REGEX.exec(cmd)?.groups?.name;
  if (name === undefined) return undefined;
  if (!name) {
    MessageWriterService.throwError(ErrorsAbilities.ERROR_ABILITY_USAGE);
  }
  const ability = lib.findAbility(dir, name);
  const context = loadContext(ability, dir);
  console.log(`ability "${ability.name}" (type: ${ability.type}) — run this workflow once, on the active ${ability.type}`);
  if (ability.description) console.log(ability.description);
  console.log(`from ${ability.file}`);
  if (args.length) console.log(`the human adds: ${args.join(' ')}`);
  console.log('');
  console.log(ability.body);
  console.log('');
  printContext(context, ctx);
  console.log('');
  console.log(ONE_OFF(ability.type));
  return 0;
}
