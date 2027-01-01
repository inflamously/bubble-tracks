// CLI language: help text and argument parsing. A leading "bubble" word is optional,
// and a whole phrase can be passed as one quoted argument: node bubble.js "move 2 to 5".

import { parseArgs as parseFlags } from 'node:util';
import { OWNERSHIPS, TITLE_GUIDANCE, type RenderOpts } from '../index.js';
import type { ExtensionRegistry } from '../extensions/index.js';
import { BUBBLE_ADDRESS_REGEX, BUBBLE_RANGE_REGEX } from '../positions.js';

export type CliOpts = ReturnType<typeof flags>['values'];

/** The shared registry and the CLI settings for one invocation. */
export interface Ctx {
  dir: string;
  opts: CliOpts;
  renderOpts: RenderOpts;
  registry: ExtensionRegistry;
}

const OPTION_NAME_REGEX = /'(?<name>-[^' ]+)/;

const OPTIONS = {
  ascii: { type: 'boolean' },
  fog: { type: 'boolean' },
  force: { type: 'boolean' },
  closed: { type: 'boolean' },
  all: { type: 'boolean' },
  draft: { type: 'boolean' },
  commit: { type: 'boolean' },
  dir: { type: 'string' },
  at: { type: 'string' },
  to: { type: 'string' },
  ownership: { type: 'string' },
  help: { type: 'boolean', short: 'h' },
} as const;

/** What an option that came without its value needs, said in the bubble language. */
const NEEDS: Record<string, string> = {
  '--to': '--to needs a track name',
  '--ownership': `--ownership needs a mode: ${OWNERSHIPS.join(', ')}`,
};

const flags = (args: string[]) => parseFlags({ args, options: OPTIONS, allowPositionals: true, tokens: true });

export const HELP = `bubble-tracks — the bubble language

  switch [name] [title]         resume track <name>, or create it; no name = the current (else default) track.
                                A new name close to an open track (flow for flow-analysis) is refused: create makes it.
                                Names ignore case: Dev resumes dev, and create refuses a case-only twin
  create <name> [title]         create a new track (refuses if it exists) and make it current
  create <name> [title] --draft create it as a draft: the proposal, stored. Every plan command works on it and
                                show prints it with its guards, but nothing is active: project edits are
                                blocked and done refuses. The goal, hints and boundaries can
                                still be changed without --force
  approve                       the human's go: turn the current draft into a normal track.
                                A Git-enabled draft creates and switches to bubble/<track> from the current branch
  git enable                    give existing and future bubbles on this track stable UUIDs in a Git working tree.
                                On an approved track, offer a branch without switching
  git branch                    create and switch to bubble/<track> for an approved Git track.
                                Forks share the parent branch. On resume, switch verifies the checkout and base
  switch <name> --ownership <MODE>
                                set who does the bubbles' work on that track (create and init take it too):
                                agent (the default), hybrid (the human chooses for each bubble, see own) or
                                user (the human does every bubble; the agent hints and checks it).
                                A hybrid track stays hybrid. After the first done, agent and user only
                                move into hybrid: agent -> hybrid <- user
  tracks [--closed | --all]     list the tracks, current marked →; closed ones are hidden unless
                                --closed (only closed) or --all (everything)
  close <name> --force          finish and archive a track: read-only for good, no reopen. Also closes
                                all its forks (side tracks stay open). Standard parent bubbles finish
                                automatically. On forks, human-led Hybrid parents wait for acceptance
  delete <name> --force         delete a track (not the current one, unless it is a draft)
  fork [N] <name>               build on bubble N in a child track <name>; the bubble waits for it. Makes it current
  diverge [N] <name> [title]    go a different direction from bubble N in a side track <name> (titled after
                                the bubble unless given); nothing waits. Makes it current
  init <title>                  create the default track (.bubble-tracks/track.json)

  show                          render the current track + list its bubbles
  add <title>   | add ? [why]   append a todo (or fog) bubble; a fog says in one line why it's unclear
                                Use ${TITLE_GUIDANCE} for bubble titles.
                                The CLI warns and keeps the full title if it falls outside these limits.
  insert at N <title> | insert at N ? [why]
                                insert a todo (or fog) bubble at position N
  remove N | N:M                delete a bubble or a range (not while its fork or side track is open)
  move N to M | move N:M to M   move a bubble or block so it starts at M
  move N | N:M --to <track>     move a bubble or block to the end of another track
                                If the move would drop Git UUIDs, enable Git on the destination first
                                or repeat with --force to discard them
  rename N <title>              retitle a planned bubble
  title <text>                  rename the track itself
  goal <text>                   set the track's goal once: the one end result every bubble serves
                                (a new goal is a new track; --force rewords it, after the human confirms)
  guard <text> | guard N <text> add a guard (what not to do; read before acting), or rewrite guard N
  guard drop N | guard drop --all
                                drop guard N, or all of them (--all needs --force, after the human confirms)
  guard show                    list the guards (also printed on switch and after every guard change)
  handoff <note> | handoff -    save (or clear) the note a fresh chat reads to resume
  hint N <text>                 add a hint, a note for that bubble: three at most, shown numbered
  hint N M <text> --force | hint N M - --force | hint N - --force
                                overwrite hint M, drop it, or drop them all, after the human confirms
                                (a draft needs no --force)
  boundary N <places> [--force] | boundary N - --force
                                set the places that bubble's work may touch, apart from its hints, or clear
                                them; replacing or clearing needs --force, after the human confirms
                                (not on a draft)
  own [N | N:M] [user | user+agent | agent] | own [N | N:M] -
                                store who does the bubbles' work, as the human chose: user (the default
                                word: they do it alone), user+agent (a pair, the human drives; both are
                                ◆ ◈ ◇ on the line) or agent (- for short); not done ones. A new bubble
                                on a hybrid track has no owner until then. Another owner than the
                                track's own turns an agent or user track hybrid, for good (needs
                                --force, after the human confirms)
  fog [N | N:M] [predict | research]
                                turn bubbles into fog (done ones need --force); with a word, also
                                say what they wait for, as next does
  why [N] <text> | why [N] -    say (or clear) why a fog bubble is unclear: not what it is
  next [N] predict | next [N] research
                                say what a fog waits for: the agent predicts the bubble and the human
                                confirms, or the agent researches and the human guides. It stays fog
  answer [N] <text> | answer [N] -
                                keep (or clear) the human's own words on a fog that stays fog
  fill [N] <title>              the human's content for a fog bubble: fog -> todo
  done                          pop the active bubble after the human accepts it. The last one closes the
                                track and its forks for good. Automatic completion of parent bubbles
                                stops at each human-led Hybrid parent for separate acceptance
  done --commit <file>...       on a Git track branch, commit only the accepted files and record the checkpoint.
                                Name files relative to the project. Stage new files first. Plain done makes no commit

  research [N] [focus]          print the research workflow and bubble N's context, to run once
                                (subagents welcome); it changes nothing itself
  predict [N] [title]           print the predict workflow and fog N's context, to run once: the agent
                                proposes the bubble, the human decides. With a title, store it as the
                                prediction on fog N; the fog stays fog until the human decides
  finding N <text> | finding N M - | finding N -
                                note what research found for bubble N (a guide or tip, with its source),
                                drop finding M, or drop them all
  verify                        print the verify workflow and the whole track, to run once without the
                                chat's context (a subagent); it reports the plan's gaps and changes nothing
  review                        print the review workflow and the active bubble's context, to run once when
                                its work is finished and before done; it changes nothing itself

  abilities                     list the abilities: name, type, project or user, description
  bubble:<ability> [text]       print an ability's workflow to run once on the active bubble or track
                                (<name>.md in .bubble-tracks/abilities/, then ~/.bubble-tracks/abilities/)

  N: position on the track (omitted = the active bubble). N:M: N through M, inclusive.
  MODE: ${OWNERSHIPS.join(' | ')}
  Options: --dir <repo> (default: cwd)   --ascii (or BUBBLES_ASCII=1)   --force
           --to <track> (or --to=<track>): add, insert, hint and boundary write into that track; the current track stays current
           a word that starts with - is an option; put text like that after --:  hint 2 -- -v means verbose
           options go before or after the text, each once: an option inside the text is refused
           color on a terminal; BUBBLES_COLOR=1/0 forces it, NO_COLOR disables it
           add <title> --at N  and  add --fog [title]  still work.
  Exit codes: 0 ok, 1 error, 3 (show only) active bubble is fog — needs the human`;

/** Node's parse errors are long and speak its own syntax; say them in the bubble language. */
function flagError(err: Error & { code?: string }): Error {
  const name = OPTION_NAME_REGEX.exec(err.message)?.groups?.name;
  if (err.code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION') return new Error(`unknown option "${name}" — try: help (text starting with - goes after --)`);
  if (err.code === 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE') return new Error(NEEDS[name ?? ''] ?? `${name} needs a value`);
  return err;
}

/** Node keeps the last of a repeated option and lifts an option out of the text around it, both
 *  silently: "add Move --to spacing --to x" would add "Move" to x. Refuse both instead (a repeat
 *  with the same value changes nothing, so it passes). */
function checkOptions(tokens: NonNullable<ReturnType<typeof flags>['tokens']>): void {
  const seen = new Map<string, string | undefined>();
  let words = 0; // positionals so far, a leading "bubble" not counted; past 1 they are the text
  for (const [i, t] of tokens.entries()) {
    if (t.kind === 'option-terminator') return;
    if (t.kind === 'positional') {
      if (!(words === 0 && t.value === 'bubble')) words++;
      continue;
    }
    if (seen.has(t.name) && seen.get(t.name) !== t.value) {
      throw new Error(`${t.rawName} given twice — give it once (text starting with - goes after --)`);
    }
    seen.set(t.name, t.value);
    if (words > 1 && tokens.slice(i + 1).some(n => n.kind === 'positional')) {
      throw new Error(`${t.rawName} splits the text — put options after it (text starting with - goes after --)`);
    }
  }
}

/**
 * Parse command words and options before routing a CLI invocation.
 *
 * @param argv Arguments after the runtime and script name. A leading `bubble` is optional.
 *   A single positional phrase is split on whitespace. Use `--` before text starting with a dash.
 * @returns The command, remaining positional arguments in order, and named options.
 * @throws For unknown flags, missing values, conflicting repeats or options that split text.
 */
export function parseArgs(argv: string[]): { cmd: string | undefined; args: string[]; opts: CliOpts } {
  let parsed;
  try {
    parsed = flags(argv);
  } catch (err) {
    throw flagError(err as Error);
  }
  checkOptions(parsed.tokens!);
  const { values: opts, positionals } = parsed;
  // A whole phrase passed as one argument: "move 2 to 5".
  const [first] = positionals;
  const pos = positionals.length === 1 && first !== undefined ? first.trim().split(/\s+/) : positionals;
  if (pos[0] === 'bubble') pos.shift();
  return { cmd: pos[0], args: pos.slice(1), opts };
}

/** Check for a digits-only token. `resolveBubble` in the model checks positions against the track. */
export const isAddr = (s: unknown): s is string => typeof s === 'string' && BUBBLE_ADDRESS_REGEX.test(s);
/** Recognize the syntax `N` or `N:M`. The model checks order and bounds. */
export const isRange = (s: unknown): s is string => typeof s === 'string' && BUBBLE_RANGE_REGEX.test(s);

/**
 * Consume one required bubble address, leaving the rest of the command for its operation.
 *
 * @param args Mutable positional arguments after the command name.
 * @param usage Syntax to show if the first word is missing or is not a number.
 * @returns The first word as a numeric string. For `hint 3 2 new text`, this returns `'3'` and leaves `['2', 'new', 'text']`.
 */
export function needAddr(args: string[], usage: string): string {
  if (!isAddr(args[0])) throw new Error(`usage: ${usage}`);
  return args.shift()!;
}
