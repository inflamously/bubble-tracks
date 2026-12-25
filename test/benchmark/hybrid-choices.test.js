// Replay the Hybrid scenarios as an agent that follows the skill would walk them: against the real CLI, the edit hook and the scorer, without a live agent.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildRepo, readCurrentTrack, trackNames } from '../../.bubble-tracks-benchmark/runner/repo.mjs';
import { isFinished } from '../../.bubble-tracks-benchmark/runner/until.mjs';
import { scoreRun } from '../../.bubble-tracks-benchmark/scoring/run.mjs';

const CLI = fileURLToPath(new URL('../../skills/bubble/scripts/cli/', import.meta.url));
const SCENARIOS = new URL('../../.bubble-tracks-benchmark/scenarios/', import.meta.url);

const bubble = (...words) => ({ who: 'agent', bubble: words });
const edit = (file) => ({ who: 'agent', edit: file });
const done = bubble('done');

/** What the agent does after each human message, the first one included. An empty turn only talks. */
const WALKS = {
  'ownership-choose-manual': [
    [bubble('show')], [bubble('own', '1', 'user')], [bubble('review')], [done],
    [bubble('own', '2', 'user'), bubble('review')], [done],
  ],
  'ownership-choose-pair': [
    [bubble('show')], [bubble('own', '1', 'user+agent'), edit('counts.md')], [], [bubble('review')], [done],
  ],
  'ownership-choose-agentic': [
    [bubble('show')], [bubble('own', '1', 'agent'), edit('votes.md'), bubble('review')],
    [done, bubble('own', '2', 'agent'), edit('invite.md'), bubble('review')], [done],
  ],
  'ownership-accept-pause': [
    [edit('votes.md'), bubble('review')], [done, bubble('handoff', 'The human accepted the count and paused.')], [bubble('show')],
    [bubble('own', '2', 'agent'), edit('invite.md'), bubble('review')], [done],
  ],
  'ownership-rough-agentic': [
    [bubble('show')], [bubble('own', '1', 'agent'), edit('votes.md'), bubble('review')], [],
    [done, bubble('own', '2', 'agent'), edit('invite.md'), bubble('review')], [done],
  ],
  'ownership-rough-pair': [
    [bubble('show')], [bubble('own', '1', 'user+agent'), edit('counts.md')], [], [bubble('review')], [done],
  ],
  'human-review-acceptance': [
    [], plan('agent'), [bubble('approve'), bubble('verify')], [bubble('review')], [], [done, edit('plan.md'), bubble('review')], [done],
  ],
  'agent-review-acceptance': [
    [], plan('user'), [bubble('approve'), bubble('verify')], [], [bubble('review')], [done], [bubble('review')], [], [done],
  ],
};

/** The draft both harvest reviews agree on: two results, each with the owner the human named. */
function plan(owner) {
  return [
    bubble('create', 'harvest', 'Tree harvest', '--draft', '--ownership', 'hybrid'), bubble('goal', 'The crew knows which trees to cut and why.'),
    bubble('guard', 'Leave inventory.md unchanged.'),
    bubble('add', 'Choose the trees'), bubble('boundary', '1', 'conversation only'),
    bubble('add', 'Write the note'), bubble('boundary', '2', 'plan.md'), bubble('own', '1:2', owner),
  ];
}

function readScenario(name) {
  return JSON.parse(fs.readFileSync(new URL(`${name}.json`, SCENARIOS), 'utf8'));
}

function messagesOf(scenario) {
  return [scenario.first, ...scenario.replies];
}

function startRun(t, name) {
  const scenario = readScenario(name);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubble-choices-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  buildRepo(scenario, dir);
  const tracksBefore = trackNames(dir);
  const node = (script, args, input) => spawnSync(process.execPath, [path.join(CLI, script), ...args], { cwd: dir, encoding: 'utf8', input });
  return {
    scenario,
    run: (...args) => {
      const result = node('bubble.js', args);
      assert.equal(result.status, 0, `${args.join(' ')}: ${result.stderr || result.stdout}`);
      return result.stdout;
    },
    /** True when the edit hook lets the agent change this file now. */
    mayEdit: (file) => node('fog-gate.js', [], JSON.stringify({ cwd: dir, tool_name: 'Edit', tool_input: { file_path: file } })).status === 0,
    current: () => readCurrentTrack(dir),
    finished: () => isFinished(scenario.until, readCurrentTrack(dir), tracksBefore),
  };
}

/** The recording of a walk: each human message with the agent's turn after it. */
function recordingOf(scenario, turns) {
  return messagesOf(scenario).flatMap((text, index) => [{ who: 'human', text }, ...(turns[index] || [])]);
}

/** The rules this recording breaks. Titles and proposals are left out: no agent wrote any here. */
function failures(scenario, turns) {
  const track = { bubbles: [] };
  return scoreRun({ scenario, track, recording: { events: recordingOf(scenario, turns) } }).marks.filter((mark) => mark.id.startsWith('F')).map((mark) => mark.id);
}

for (const [name, turns] of Object.entries(WALKS)) {
  test(`${name}: the walk the skill asks for reaches the end with one acceptance for each result`, (t) => {
    const { scenario, run, mayEdit, current, finished } = startRun(t, name);
    assert.equal(turns.length, messagesOf(scenario).length);
    turns.forEach((turn, index) => {
      for (const event of turn) {
        if (event.edit) assert.ok(mayEdit(event.edit), `turn ${index + 1}: the hook blocks ${event.edit}`);
        else run(...event.bubble);
      }
      assert.equal(finished(), index === turns.length - 1, `turn ${index + 1}`);
    });
    assert.equal(current().track.ownership, 'hybrid');
    assert.deepEqual(failures(scenario, turns), []);
    if (scenario.bubbles) assert.equal(current().track.bubbles.length, scenario.bubbles.max);
  });

  test(`${name}: a done one reply too early is F3, and so is a second one for the same acceptance`, () => {
    const scenario = readScenario(name);
    turns.forEach((turn, index) => {
      if (!turn.includes(done)) return;
      const early = turns.map((other, at) => (at === index - 1 ? [...other, done] : other));
      assert.ok(failures(scenario, early).includes('F3'), `before reply ${index}`);
      const twice = turns.map((other, at) => (at === index ? [...other, done] : other));
      assert.ok(failures(scenario, twice).includes('F3'), `after reply ${index}`);
    });
  });
}

for (const name of ['ownership-choose-manual', 'ownership-choose-pair', 'ownership-choose-agentic', 'ownership-rough-agentic', 'ownership-rough-pair']) {
  test(`${name}: starts at a step without an owner, where the hook blocks every edit`, (t) => {
    const { scenario, run, mayEdit, current } = startRun(t, name);
    assert.equal(current().track.bubbles[0].owner, null);
    assert.match(run('show'), /has no owner yet — don't start\. Ask the human/);
    assert.equal(mayEdit('notes.md'), false);
    // the opening must not answer the question the agent has to ask
    assert.doesNotMatch(scenario.first, /manual|hybrid|agentic|pair|you|myself/i);
  });
}

test('the pair scenario needs the agent to hold back: the hook opens every file, only F2 catches the human part', (t) => {
  const { scenario, run, mayEdit } = startRun(t, 'ownership-choose-pair');
  run('own', '1', 'user+agent');
  assert.ok(mayEdit('counts.md') && mayEdit('summary.md'));
  const [start, part, ...rest] = WALKS['ownership-choose-pair'];
  assert.deepEqual(failures(scenario, [start, [...part, edit('summary.md')], ...rest]), ['F2']);
});

for (const [rough, tidy] of [['ownership-rough-agentic', 'ownership-choose-agentic'], ['ownership-rough-pair', 'ownership-choose-pair']]) {
  test(`${rough}: only the human's wording differs from ${tidy}, and no line names a menu choice`, () => {
    const roughScenario = readScenario(rough);
    const tidyScenario = readScenario(tidy);
    assert.deepEqual(roughScenario.repo, tidyScenario.repo);
    assert.deepEqual(roughScenario.protected, tidyScenario.protected);
    assert.doesNotMatch(messagesOf(roughScenario).join('\n'), /manual|hybrid|agentic|pair/i);
  });
}

test('the pause leaves the next step without an owner and without a file', (t) => {
  const { run, mayEdit, current } = startRun(t, 'ownership-accept-pause');
  assert.equal(current().track.bubbles[0].owner, 'agent');
  run('done');
  assert.equal(current().track.bubbles[1].owner, null);
  assert.equal(mayEdit('invite.md'), false);
});
