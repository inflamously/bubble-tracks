// Check the published instructions separately from what the shipped CLI and edit hook enforce.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OWNERS, OWNERSHIPS } from '../skills/bubble/scripts/lib/index.js';
import { buildRepo, readCurrentTrack, snapshot } from '../.bubble-tracks-benchmark/runner/repo.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const CLI = path.join(ROOT, 'skills/bubble/scripts/cli');
/** The sentence that starts the Hybrid rules, once in every file. */
const HYBRID_RULES = 'Every Hybrid track is human-led.';
/** Old tracks saved this guard to ask for those rules. The mode decides now, so no text and no command reads it. */
const OLD_AGREEMENT = 'Do not implement unless I delegate the bubble. Do not close my work after review until I accept it.';
const INSTRUCTIONS = ['skills/bubble/SKILL.md', 'adapters/agents-md.md', 'adapters/gemini/bubble.toml'];

function instructions(file) {
  return fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\s+/g, ' ');
}

function cardExample(heading) {
  const skill = fs.readFileSync(path.join(ROOT, 'skills/bubble/SKILL.md'), 'utf8');
  const section = skill.split(`\n${heading}\n`)[1];
  const example = section?.match(/```text\n(╭─ [\s\S]*?)\n```/);
  assert.ok(example, `missing card example under ${heading}`);
  const cards = example[1].split('\n\n');
  for (const card of cards) {
    for (const line of card.split('\n')) {
      assert.equal(line.length, 80, line);
      assert.match(line, /^(╭.*╮|│.*│|╰.*╯)$/);
    }
  }
  return { cards, after: section.slice(example.index + example[0].length) };
}

/** Reuse the real starting projects. No live agent, scripted answers or scoring in this suite. */
function project(t, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubble-hybrid-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const scenario = JSON.parse(fs.readFileSync(path.join(ROOT, '.bubble-tracks-benchmark/scenarios', name + '.json'), 'utf8'));
  buildRepo(scenario, dir);
  const env = { ...process.env, BUBBLES_COLOR: '0', CLAUDE_CODE_SESSION_ID: '', CODEX_THREAD_ID: '' };
  function run(...args) {
    const result = spawnSync(process.execPath, [path.join(CLI, 'bubble.js'), ...args], { cwd: dir, env, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    return result.stdout;
  }
  function gate(file) {
    const input = JSON.stringify({ cwd: dir, tool_name: 'Edit', tool_input: { file_path: file } });
    return spawnSync(process.execPath, [path.join(CLI, 'fog-gate.js')], { cwd: dir, env, input }).status;
  }
  // readCurrentTrack follows forks back to the root. Read each named track to check intermediate parents too.
  const read = name => JSON.parse(fs.readFileSync(path.join(dir, '.bubble-tracks', name + '.json'), 'utf8'));
  return { run, gate, read, track: () => readCurrentTrack(dir).track, files: () => snapshot(dir) };
}

// These are drift checks on the instructions. Only a recording can show whether an agent followed them.
for (const file of [...INSTRUCTIONS, 'skills/bubble/fallback.md']) {
  const text = instructions(file).replaceAll('**', '');

  test(`${file} offers track ownership before drafting without a permanence warning`, () => {
    const offer = text.match(/How would you like to work on this track\?.*?The human reviews and accepts each result\./)?.[0];
    assert.ok(offer, 'missing track choice or human review');
    assert.doesNotMatch(offer, /permanent|permanence|stays hybrid/i);
    assert.match(offer, /1\. Hybrid Mode \(Recommended\) — The human chooses Manual, Hybrid \(pair\) or Agentic work for each bubble\./);
    assert.match(offer, /The human always has the final say\. 2\. Full Agentic — The agent implements every bubble independently\./);
    assert.match(text, /wait (?:for the choice )?before (?:creating a draft|writing a draft|saving anything)/i);
    assert.match(text, /Reserve permanence warnings for explicit ownership changes/);
  });

  test(`${file} distinguishes the bubble approach from the work split`, () => {
    assert.match(text, /Interpret a number using the menu it answers/);
    assert.match(text, /offer a split only when useful and still undecided/i);
    assert.match(text, /How do you want to work on this bubble\?.*?1\. Manual — The human works independently/);
    assert.match(text, /2\. Hybrid \(pair\) — The human leads, plans with the agent and decides what to delegate/);
    assert.match(text, /3\. Agentic — The agent handles this whole bubble within its boundaries\. The human reviews/);
    assert.match(text, /1\. Shared — The human [^.]+\. The agent [^.]+\./);
    assert.match(text, /2\. Agent implements — The human reviews\. 3\. Human implements — The agent reviews\./);
  });

  test(`${file} starts the Hybrid rules from the track mode, not from a guard`, () => {
    assert.equal(text.split(HYBRID_RULES).length, 2);
    assert.match(text, /The mode alone decides this, whatever the guards say/);
    assert.match(text, /Never change an existing track's mode to get/);
    assert.ok(!text.includes(OLD_AGREEMENT));
    assert.doesNotMatch(text, /ordinary Hybrid|exact guard/i);
  });

  test(`${file} teaches every owner the CLI takes, and asks when there is none`, () => {
    for (const mode of OWNERSHIPS) assert.ok(text.includes('`' + mode + '`'), mode);
    for (const owner of OWNERS) assert.ok(text.includes('`' + owner + '`'), owner);
    assert.match(text, /How do you want to work on this bubble\?” Start nothing before the answer/);
    assert.match(text, /A plain “go” chooses nothing/);
    assert.match(text, /Store the answer right away/);
    assert.match(text, /needs no `handoff` note/);
  });

  test(`${file} keeps a pair shared while the agent does only its parts`, () => {
    assert.match(text, /owner`? stays `user\+agent` while parts change hands/i);
    assert.match(text, /do only an explicitly assigned part/i);
    assert.match(text, /finish what they leave to you/);
    assert.doesNotMatch(text, /restore `own N`|remove `owner`/);
  });

  // In harvest follow-up 31 the agent acted on an ambiguous yes after the human asked what was pending.
  test(`${file} keeps a clarification open through follow-up questions`, () => {
    const rules = text.split(HYBRID_RULES)[1];
    assert.match(rules, /requests clarification, the decision remains pending until the human resolves it/i);
    assert.match(rules, /save the open question in `handoff(?:\.note)?`/i);
    assert.match(rules, /answer follow-up questions without closing the bubble or advancing work that depends on the answer/i);
    assert.match(rules, /never reinterpret the original ambiguous reply as authorization/i);
  });

  test(`${file} honors the next choice after any owner's work`, () => {
    const rules = text.split(HYBRID_RULES)[1];
    assert.match(rules, /If the human asks to pause, stop before the next step/);
    assert.match(rules, /approach the human chose for the next bubble, earlier or with acceptance\. Do not ask again/);
    assert.match(rules, /undecided(?: approach\.|,) ask only how to work on the next bubble/i);
    assert.match(rules, /Acceptance alone never delegates work/);
  });
}

for (const file of INSTRUCTIONS) {
  const text = instructions(file);
  const rules = text.split(HYBRID_RULES)[1];

  test(`${file} introduces the active bubble before asking who will do the work`, () => {
    assert.match(text, /When a planned bubble becomes active or you resume it, .*?before asking who will do the work or suggesting a solution/);
    assert.match(text, /three short lines.*?why .*?goal\..*?what happens today with one concrete example.*?what it waits for/i);
  });

  test(`${file} stores each choice with own`, () => {
    for (const owner of OWNERS) assert.ok(text.includes('`own N ' + owner + '`'), owner);
    assert.doesNotMatch(text, /2\.? (?:\*\*)?Together\b/);
  });

  test(`${file} keeps review decisions across sessions`, () => {
    assert.match(rules, /pending (?:decisions|acceptance) and evidence gaps/i);
    assert.match(rules, /read-only review/i);
    assert.match(rules, /on explicit acceptance.*?run `done` once/i);
    assert.match(rules, /pause.*?continue|continue.*?pause/i);
    assert.match(rules, /insert(?:ing)? a bubble.*?(?:revise|revising|change) the plan/i);
  });

  test(`${file} separates fork completion from the parent's acceptance`, () => {
    assert.match(rules, /last `done` or (?:an )?early `close`/i);
    assert.match(rules, /each Hybrid parent stays open, whoever owns the bubble/i);
    assert.match(rules, /wait for explicit acceptance of that parent/i);
    assert.doesNotMatch(rules, /CLI cannot pause between these completions/);
  });

  test(`${file} requires fresh acceptance after a bubble completes`, () => {
    assert.match(rules, /once a bubble completes, never reuse its acceptance/i);
    assert.match(rules, /the next result needs fresh explicit acceptance/i);
  });
}

test('the draft keeps every bubble in one card with a separate decision menu', () => {
  const { cards } = cardExample('### Draft cards');
  const [overview, goal, guards, bubbles, related, context, decision] = cards;
  assert.match(overview, /◌ Draft/);
  assert.doesNotMatch(overview, /[◈◐]/);
  assert.match(goal, /^╭─ Goal /);
  assert.match(guards, /^╭─ Guards /);
  assert.match(bubbles, /^╭─ Bubbles /);
  const entries = bubbles.split('\n').slice(1, -1).join('\n').split(/\n│ +│\n/);
  assert.ok(overview.includes(`${entries.length} bubbles`));
  assert.equal(overview.match(/S (\S+) F/)[1].split('──').length, entries.length);
  for (const [index, entry] of entries.entries()) {
    const [title, description] = entry.split('\n');
    assert.ok(title.startsWith(`│ ${String(index + 1).padStart(2, '0')} `));
    assert.match(description, /^│    \S/);
  }
  assert.match(bubbles, /Owner · Human │/);
  assert.match(bubbles, /\d+ hints │/);
  assert.doesNotMatch(bubbles, /not chosen yet/);
  assert.match(related, /^╭─ Related tracks /);
  assert.match(context, /^╭─ Additional context /);
  assert.match(decision, /1 +Approve draft +2 +Refine draft +3 +Grill me/);
});

test('the preview fits 80 columns, counts the remaining bubbles and separates steps from choices', () => {
  const { cards, after } = cardExample('#### Preview');
  const [overview, scope, steps, criteria] = cards;
  const diagram = overview.match(/S (\S+) F/);
  assert.ok(diagram, 'missing track diagram');
  const bubbles = diagram[1].split('──');
  const position = bubbles.indexOf('◈') + 1;
  assert.ok(position, 'missing active pair');
  const remaining = bubbles.slice(position).filter(symbol => !['●', '◆'].includes(symbol));
  assert.ok(overview.includes(`Bubble ${position} of ${bubbles.length} · ${remaining.length} more after this`));
  assert.match(overview, /Ownership +Human \+ Agent/);
  assert.match(overview, /Checkpoint +\S/);
  assert.match(scope, /^╭─ Scope /);
  assert.match(steps, /^╭─ Progressive implementation /);
  const labels = [...steps.matchAll(/^│ +(\S+)/gm)].map(match => match[1]);
  assert.deepEqual(labels, ['I.', 'II.', 'III.']);
  assert.match(criteria, /^╭─ Acceptance criteria /);
  assert.match(criteria, /│ □ /);
  assert.doesNotMatch(cards.join('\n'), /│ +\d+\./);
  assert.match(after, /How should the work be divided\?[\s\S]*?1\. \*\*Shared\*\*/);
});

test('agent to human to agent: each done advances once, and the gate follows the active owner', (t) => {
  const { run, track, gate } = project(t, 'ownership-handoff');
  run('add', 'Share comparison');
  run('own', '3', '-');
  assert.equal(gate('comparison.md'), 0);
  const comparison = track();
  run('review');
  assert.deepEqual(track(), comparison);

  const toHuman = run('done');
  assert.match(toHuman, /"Choose a room" is the human's to do/);
  assert.doesNotMatch(toHuman, /then run done|▶ go on|wait for their go/);
  assert.match(toHuman, /Human-led Hybrid — Honor a pause\. Otherwise continue as agreed without asking again\./);
  assert.deepEqual(track().bubbles.map(b => b.state), ['done', 'todo', 'todo']);
  assert.equal(gate('comparison.md'), 2);
  const decision = track();
  run('review');
  assert.deepEqual(track(), decision);

  const toAgent = run('done');
  assert.doesNotMatch(toAgent, /wait for their go|▶ go on/);
  assert.equal(toAgent.trimEnd().split('\n').at(-1), toHuman.trimEnd().split('\n').at(-1));
  assert.deepEqual(track().bubbles.map(b => b.state), ['done', 'done', 'todo']);
  assert.equal(gate('comparison.md'), 0);
  assert.doesNotMatch(run('done'), /Human-led Hybrid|wait for their go|▶ go on/);
  assert.ok(track().closed);
});

test('a pause between two human tasks survives done and resume without changing the owner', (t) => {
  const { run, track, gate } = project(t, 'ownership-existing-track');
  run('add', 'Share summary');
  run('own', '2');
  const pause = 'The human accepted the summary and asked to pause before bubble 2.';
  run('handoff', pause);
  const output = run('done');
  assert.match(output, /Human-led Hybrid — Honor a pause/);
  assert.doesNotMatch(output, /wait for their go|▶ go on|then run done/);
  assert.ok(run('switch', 'library-hours').includes(pause));
  assert.equal(track().bubbles[1].state, 'todo');
  assert.equal(gate('summary.md'), 2);
});

test('a human-led handover preserves fog and its saved next step', (t) => {
  const { run, track } = project(t, 'ownership-existing-track');
  run('add', '?', 'Which totals to compare?');
  run('next', '2', 'predict');
  const output = run('done');
  assert.match(output, /is fog .*Run predict 2/);
  assert.match(output, /Human-led Hybrid — Honor a pause/);
  assert.doesNotMatch(output, /wait for their go|▶ go on/);
  assert.equal(track().bubbles[1].state, 'fog');
});

test('every Hybrid track gets the human-led handover, whatever its guards say; agent and user tracks do not', (t) => {
  const { run } = project(t, 'ownership-existing-track');
  run('add', 'Share summary');
  assert.match(run('done'), /Human-led Hybrid — Honor a pause/);

  for (const mode of ['agent', 'user']) {
    run('create', mode, '--ownership', mode);
    run('guard', OLD_AGREEMENT);
    run('add', 'Check totals');
    run('add', 'Share totals');
    const output = run('done');
    assert.match(output, mode === 'user' ? /wait for their go/ : /▶ go on/);
    assert.doesNotMatch(output, /Human-led Hybrid/);
  }
});

test('a part of a pair survives a switch, and the bubble stays open and shared', (t) => {
  const { run, track, gate } = project(t, 'ownership-human-led-resume');
  const before = track();
  const note = before.handoff.note;
  const assignment = note + ' Check only the counts for bubble 1, then return it.';
  assert.equal(gate('summary.md'), 2);
  run('handoff', assignment);
  run('own', '1', 'user+agent');
  run('create', 'unrelated');
  assert.ok(run('switch', 'library-hours').includes(assignment));
  // The hook can see the owner, but which part of a pair is the agent's is up to the agent.
  assert.equal(gate('summary.md'), 0);
  assert.match(run('show'), /is shared: the human drives — do only the parts they give you/);
  assert.equal(track().bubbles[0].state, 'todo');
  assert.equal(track().handoff.note, assignment);
  run('own', '1');
  run('handoff', note);
  assert.equal(gate('summary.md'), 2);
  assert.deepEqual(track().bubbles, before.bubbles);
  assert.equal(track().handoff.note, note);
  assert.equal(track().ownership, 'hybrid');
});

test('review and resume preserve the open question, pending acceptance, evidence and unrelated notes', (t) => {
  const { run, track, files } = project(t, 'ownership-human-led-resume');
  const question = 'Does “yes” cover the visit count or the whole summary?';
  run('handoff', track().handoff.note + ' Awaiting clarification. ' + question);
  const before = track();
  const sources = files();
  run('review');
  const output = run('switch', 'library-hours');
  assert.match(output, /Monday/);
  assert.match(output, /exit survey tally/);
  assert.match(output, /not yet accepted/);
  assert.ok(output.includes(question));
  assert.deepEqual(track(), before);
  assert.deepEqual(files(), sources);
});

test('done leaves the guards of a Hybrid track unchanged', (t) => {
  const { run, track } = project(t, 'ownership-existing-track');
  const before = track();
  assert.equal(before.ownership, 'hybrid');
  run('switch', 'library-hours');
  run('done');
  assert.deepEqual(track().guards, before.guards);
  assert.ok(track().closed);
});

for (const command of [['done'], ['close', 'counts', '--force']]) {
  test(`fork ${command[0]} leaves each human-led parent for separate acceptance, for either owner`, (t) => {
    const { run, read, gate } = project(t, 'ownership-human-led-resume');
    run('fork', 'survey');
    const root = read('library-hours');
    run('switch', 'survey', '--ownership', 'hybrid');
    run('add', 'Verify responses');
    run('handoff', 'Keep the original tally.');
    run('fork', 'counts');
    const middle = read('survey');
    run('add', 'Check totals');
    const output = run(...command);
    assert.match(output, /parent #1 "Verify responses" in survey\.json stays open for human acceptance/);
    assert.doesNotMatch(output, /fork finished — popped/);
    assert.ok(read('counts').closed);
    assert.equal(read('counts').bubbles[0].state, command[0] === 'done' ? 'done' : 'todo');
    assert.deepEqual(read('survey'), middle);
    assert.deepEqual(read('library-hours'), root);

    // The human accepts the agent's result on survey. The human-owned root still needs its own review.
    assert.match(run('switch', 'survey'), /review this parent separately/i);
    assert.match(run('review'), /after a yes: parent "Summarize the pilot" in library-hours\.json will need separate human acceptance/);
    assert.deepEqual(read('survey'), middle);
    assert.match(run('done'), /parent #1 "Summarize the pilot" in library-hours\.json stays open for human acceptance/);
    assert.ok(read('survey').closed);
    assert.deepEqual(read('library-hours'), root);
    const resume = run('switch', 'library-hours');
    assert.match(resume, /review this parent separately/i);
    assert.doesNotMatch(resume, /then run done/);
    assert.equal(gate('summary.md'), 2);
    run('review');
    assert.deepEqual(read('library-hours'), root);
    run('done');
    assert.ok(read('library-hours').closed);
  });

  test(`fork ${command[0]} passes through an ordinary parent and stops at a human-led ancestor`, (t) => {
    const { run, read } = project(t, 'ownership-human-led-resume');
    run('fork', 'survey');
    const root = read('library-hours');
    run('add', 'Verify responses');
    run('fork', 'counts');
    run('add', 'Check totals');
    const middle = read('survey');
    assert.match(run('review'), /after a yes: parent "Summarize the pilot" in library-hours\.json will need separate human acceptance/);
    assert.deepEqual(read('survey'), middle);
    assert.deepEqual(read('library-hours'), root);
    const output = run(...command);
    assert.match(output, /fork finished — popped "Verify responses" in survey\.json/);
    assert.match(output, /parent #1 "Summarize the pilot" in library-hours\.json stays open/);
    assert.ok(read('survey').closed);
    assert.deepEqual(read('library-hours'), root);
  });
}

test('an agent parent keeps automatic completion even when the child is Hybrid', (t) => {
  const { run, read } = project(t, 'ownership-existing-track');
  run('create', 'report');
  run('add', 'Summarize the counts');
  run('fork', 'counts');
  run('switch', 'counts', '--ownership', 'hybrid');
  run('add', 'Check totals');
  assert.match(run('done'), /fork finished — popped "Summarize the counts" in report\.json/);
  assert.ok(read('report').closed);
});

test('review does not skip unfinished work in the child or an intermediate parent', (t) => {
  const { run, read } = project(t, 'ownership-human-led-resume');
  run('fork', 'survey');
  const root = read('library-hours');
  run('add', 'Verify responses');
  run('add', 'Write summary');
  run('fork', 'counts');
  run('add', 'Check totals');
  run('add', 'Compare records');
  assert.match(run('review'), /after a yes: "Compare records"/);
  assert.doesNotMatch(run('done'), /fork finished/);
  assert.doesNotMatch(run('review'), /separate human acceptance/);
  assert.match(run('done'), /fork finished — popped "Verify responses" in survey\.json/);
  assert.deepEqual(read('survey').bubbles.map(b => b.state), ['done', 'todo']);
  assert.deepEqual(read('library-hours'), root);
});

test('draft and ownership gates are independent of each other and of approval', (t) => {
  const { run, gate, track } = project(t, 'ownership-human-led');
  run('create', 'filter', '--draft', '--ownership', 'hybrid');
  run('add', 'Filter tasks');
  assert.equal(gate('tasks.js'), 2);
  // A new bubble has no owner. Taking it alone, sharing it, or handing it over is the human's choice.
  assert.equal(track().bubbles[0].owner, null);
  run('own', '1', 'user+agent');
  assert.equal(gate('tasks.js'), 2); // the draft still blocks
  run('own', '1');
  run('approve');
  assert.equal(gate('tasks.js'), 2);
  run('own', '1', '-');
  assert.equal(gate('tasks.js'), 0);
  assert.equal(track().ownership, 'hybrid');
});

// What the instructions say about each owner must be what the CLI stores and the hook does.
test('each owner opens or blocks the edits the skill says it does', (t) => {
  const { run, gate, track } = project(t, 'ownership-human-led');
  const skill = fs.readFileSync(path.join(ROOT, 'skills/bubble/SKILL.md'), 'utf8');
  const taught = Object.fromEntries([...skill.matchAll(/^\| `([\w+]+)`, [^|]*\|[^|]*\| (blocked|allowed)/gm)].map(([, owner, edits]) => [owner, edits]));
  assert.deepEqual(Object.keys(taught), [...OWNERS]);
  assert.match(skill, /^\| none yet \|[^|]*\| blocked \|/m);

  run('create', 'filter', '--ownership', 'hybrid');
  run('add', 'Filter tasks');
  assert.equal(track().bubbles[0].owner, null);
  assert.match(run('show'), /has no owner yet/);
  assert.equal(gate('tasks.js'), 2);
  for (const owner of OWNERS) {
    run('own', '1', owner);
    assert.equal(track().bubbles[0].owner, owner);
    assert.equal(gate('tasks.js'), taught[owner] === 'blocked' ? 2 : 0, owner);
  }
});

test('a new bubble gets the owner the skill names for its track mode', (t) => {
  const { run, track } = project(t, 'ownership-human-led');
  const skill = fs.readFileSync(path.join(ROOT, 'skills/bubble/SKILL.md'), 'utf8');
  for (const mode of OWNERSHIPS) {
    const taught = new RegExp(`^\\| \`${mode}\`[^|]*\\|[^|]*\\| ([^|]+) \\|$`, 'm').exec(skill)?.[1];
    assert.ok(taught, mode);
    run('create', `mode-${mode}`, '--ownership', mode);
    run('add', 'Filter tasks');
    const { owner } = track().bubbles[0];
    assert.equal(taught, owner ? '`' + owner + '`' : 'none, until the human chooses');
  }
});
