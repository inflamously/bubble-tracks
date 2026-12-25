// Check the published instructions separately from what the shipped CLI and edit hook enforce.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRepo, readCurrentTrack, snapshot } from '../.bubble-tracks-benchmark/runner/repo.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const CLI = path.join(ROOT, 'skills/bubble/scripts/cli');
const AGREEMENT = 'Do not implement unless I delegate the bubble. Do not close my work after review until I accept it.';
const INSTRUCTIONS = ['skills/bubble/SKILL.md', 'adapters/agents-md.md', 'adapters/gemini/bubble.toml'];

function instructions(file) {
  return fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\s+/g, ' ');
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

  // In harvest follow-up 31 the agent acted on an ambiguous yes after the human asked what was pending.
  test(`${file} keeps a clarification open through follow-up questions`, () => {
    const rules = text.split(AGREEMENT)[1];
    assert.match(rules, /requests clarification, the decision remains pending until the human resolves it/i);
    assert.match(rules, /save the open question in `handoff(?:\.note)?`/i);
    assert.match(rules, /answer follow-up questions without closing the bubble or advancing work that depends on the answer/i);
    assert.match(rules, /never reinterpret the original ambiguous reply as authorization/i);
  });

  test(`${file} honors the next choice after either owner's work`, () => {
    const rules = text.split(AGREEMENT)[1];
    assert.match(rules, /If the human asks to pause, stop before the next step/);
    assert.match(rules, /approach the human chose for the next bubble, earlier or with acceptance\. Do not ask again/);
    assert.match(rules, /undecided(?: approach\.|,) ask only how to work on the next bubble/i);
    assert.match(rules, /Acceptance alone never delegates work/);
  });
}

for (const file of INSTRUCTIONS) {
  const text = instructions(file);
  const rules = text.split(AGREEMENT)[1];
  test(`${file} separates the track choice from the guarded per-bubble agreement`, () => {
    assert.equal(text.split(AGREEMENT).length, 2);
    assert.match(text, /`hybrid` ownership and (?:this )?exact guard/);
    assert.doesNotMatch(text, /2\.? (?:\*\*)?Together\b/);
    assert.match(rules, /unrelated guards?/i);
  });

  test(`${file} limits delegated parts and keeps review decisions across sessions`, () => {
    assert.match(rules, /delegated part|explicitly assigned part/i);
    assert.match(rules, /`own N -`.*?restore `own N` immediately/i);
    assert.match(rules, /pending (?:decisions|acceptance) and evidence gaps/i);
    assert.match(rules, /read-only review/i);
    assert.match(rules, /on explicit acceptance.*?run `done` once/i);
    assert.match(rules, /pause.*?continue|continue.*?pause/i);
    assert.match(rules, /insert(?:ing)? a bubble.*?(?:revise|revising|change) the plan/i);
  });

  test(`${file} separates fork completion from the parent's acceptance`, () => {
    assert.match(rules, /last `done` or (?:an )?early `close`/i);
    assert.match(rules, /each human-led parent stays open for either owner/i);
    assert.match(rules, /wait for explicit acceptance of that parent/i);
    assert.doesNotMatch(rules, /CLI cannot pause between these completions/);
  });

  test(`${file} requires fresh acceptance after a bubble completes`, () => {
    assert.match(rules, /once a bubble completes, never reuse its acceptance/i);
    assert.match(rules, /the next result needs fresh explicit acceptance/i);
  });
}

test('agent to human to agent: each done advances once, and the gate follows the active owner', (t) => {
  const { run, track, gate } = project(t, 'ownership-handoff');
  assert.ok(track().guards.includes(AGREEMENT));
  run('add', 'Share comparison');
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
  run('guard', AGREEMENT);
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
  run('guard', AGREEMENT);
  run('add', '?', 'Which totals to compare?');
  run('next', '2', 'predict');
  const output = run('done');
  assert.match(output, /is fog .*Run predict 2/);
  assert.match(output, /Human-led Hybrid — Honor a pause/);
  assert.doesNotMatch(output, /wait for their go|▶ go on/);
  assert.equal(track().bubbles[1].state, 'fog');
});

test('only Hybrid with the exact guard gets the human-led handover', (t) => {
  const { run } = project(t, 'ownership-existing-track');
  run('guard', AGREEMENT + ' For this week.');
  run('add', 'Share summary');
  assert.match(run('done'), /wait for their go/);

  for (const mode of ['agent', 'user']) {
    run('create', mode, '--ownership', mode);
    run('guard', AGREEMENT);
    run('add', 'Check totals');
    run('add', 'Share totals');
    const output = run('done');
    assert.match(output, mode === 'user' ? /wait for their go/ : /▶ go on/);
    assert.doesNotMatch(output, /Human-led Hybrid/);
  }
});

test('guard saves the exact agreement when only case, spacing or the last full stop differs', (t) => {
  const { run, track } = project(t, 'ownership-existing-track');
  const [implement, close] = AGREEMENT.split(/(?<=\.) /);
  const variants = [AGREEMENT.slice(0, -1), AGREEMENT.toUpperCase(), ` ${AGREEMENT.replace('. ', '.\n\n')} `, implement + close];
  for (const text of variants) {
    const output = run('guard', text);
    assert.match(output, /saved in the exact wording of the human-led agreement/, text);
    assert.doesNotMatch(output, /⚠/, text);
    assert.equal(track().guards.at(-1), AGREEMENT, text);
    run('guard', 'drop', String(track().guards.length));
  }
  assert.doesNotMatch(run('guard', AGREEMENT), /exact wording|⚠/); // already exact: nothing to say
  run('add', 'Share summary');
  assert.match(run('done'), /Human-led Hybrid — Honor a pause/);
});

test('guard saves a reworded agreement as typed, and the track stays ordinary Hybrid', (t) => {
  const { run, track } = project(t, 'ownership-existing-track');
  const reworded = [
    ...AGREEMENT.split(/(?<=\.) /), // the two halves as two guards
    AGREEMENT.replaceAll('Do not', "Don't"),
    'Ask me before you build anything, and let me sign off before you finish it.',
  ];
  for (const text of reworded) {
    assert.doesNotMatch(run('guard', text), /human-led agreement|⚠/, text);
    assert.equal(track().guards.at(-1), text);
  }
  run('add', 'Share summary');
  assert.match(run('done'), /wait for their go/);
});

test('guard corrects the agreement on hybrid tracks only, also when it rewrites a guard', (t) => {
  const { run, track } = project(t, 'ownership-existing-track');
  const typed = AGREEMENT.toLowerCase().slice(0, -1);
  run('guard', 'No new deps.');
  assert.match(run('guard', String(track().guards.length), typed), /saved in the exact wording/);
  assert.equal(track().guards.at(-1), AGREEMENT);

  for (const mode of ['agent', 'user']) {
    run('create', `${mode}-led`, '--ownership', mode);
    assert.doesNotMatch(run('guard', typed), /exact wording/, mode);
    assert.match(run('guard', 'show'), new RegExp(`1 +${typed}\\n`), mode);
    assert.doesNotMatch(run('guard', '1', typed), /exact wording/, mode);
  }
});

test('temporary delegation survives a switch and returning ownership leaves the work open', (t) => {
  const { run, track, gate } = project(t, 'ownership-human-led-resume');
  const before = track();
  const note = before.handoff.note;
  const assignment = note + ' Check only the counts for bubble 1, then return it.';
  assert.equal(gate('summary.md'), 2);
  run('handoff', assignment);
  run('own', '1', '-');
  run('create', 'unrelated');
  assert.ok(run('switch', 'library-hours').includes(assignment));
  // The hook can see the owner, but scope within the assignment is up to the agent.
  assert.equal(gate('summary.md'), 0);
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

test('an unrelated guard stays unchanged and the CLI does not infer a review agreement', (t) => {
  const { run, track } = project(t, 'ownership-existing-track');
  const before = track();
  assert.equal(before.ownership, 'hybrid');
  assert.ok(!before.guards.includes(AGREEMENT));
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
    run('guard', AGREEMENT);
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

test('a standard parent keeps automatic completion even when the child is human-led', (t) => {
  const { run, read } = project(t, 'ownership-existing-track');
  run('guard', AGREEMENT + ' For this week.');
  run('fork', 'counts');
  run('switch', 'counts', '--ownership', 'hybrid');
  run('guard', AGREEMENT);
  run('add', 'Check totals');
  assert.match(run('done'), /fork finished — popped "Summarize the pilot" in library-hours\.json/);
  assert.ok(read('library-hours').closed);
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

test('draft and ownership gates are independent of the agreement and of approval', (t) => {
  const { run, gate, track } = project(t, 'ownership-human-led');
  run('create', 'filter', '--draft', '--ownership', 'hybrid');
  run('guard', AGREEMENT);
  run('add', 'Filter tasks');
  assert.equal(gate('tasks.js'), 2);
  // A guard alone cannot set an owner. The agent has to record the choice before approval.
  assert.equal(track().bubbles[0].owner, undefined);
  run('own', '1');
  run('approve');
  assert.equal(gate('tasks.js'), 2);
  run('own', '1', '-');
  assert.equal(gate('tasks.js'), 0);
  assert.deepEqual(track().guards, [AGREEMENT]);
  assert.equal(track().ownership, 'hybrid');
});
