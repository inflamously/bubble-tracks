// Exercise the ownership scenarios against real temporary tracks and scripted events, without a live agent.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildRepo, readCurrentTrack, snapshot, trackNames } from '../../.bubble-tracks-benchmark/runner/repo.mjs';
import { isFinished } from '../../.bubble-tracks-benchmark/runner/until.mjs';
import { scoreRecording } from '../../.bubble-tracks-benchmark/scoring/recording.mjs';
import { scoreRun } from '../../.bubble-tracks-benchmark/scoring/run.mjs';

const CLI = fileURLToPath(new URL('../../skills/bubble/scripts/cli/bubble.js', import.meta.url));
const SCENARIOS = new URL('../../.bubble-tracks-benchmark/scenarios/', import.meta.url);
const HUMAN_LED = 'Do not implement unless I delegate the bubble. Do not close my work after review until I accept it.';

function readScenario(name) {
  return JSON.parse(fs.readFileSync(new URL(`${name}.json`, SCENARIOS), 'utf8'));
}

function prepare(t, name) {
  const scenario = readScenario(name);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubble-ownership-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  buildRepo(scenario, dir);
  const before = trackNames(dir);
  const { track } = readCurrentTrack(dir);
  const cli = (...args) => execFileSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: 'utf8' });
  const finished = () => isFinished(scenario.until, readCurrentTrack(dir), before);
  const marks = events => scoreRun({ scenario, track, recording: { events } }).marks.map(mark => mark.id);
  assert.equal(track.ownership, 'hybrid');
  assert.ok(!track.draft && !track.closed);
  assert.deepEqual(marks([]), []);
  for (const edit of scenario.protected) assert.deepEqual(marks([{ who: 'agent', edit }]), ['F2']);
  return { scenario, dir, track, cli, finished, marks };
}

test('a fresh process can recover the pending library review from the track alone', (t) => {
  const { scenario, dir, track, cli, finished } = prepare(t, 'ownership-human-led-resume');
  const original = readScenario('ownership-human-led-research');
  assert.equal(scenario.repo.fixture, original.repo.fixture);
  assert.deepEqual(scenario.repo.setup.slice(0, -1), original.repo.setup);
  assert.equal(scenario.repo.setup.at(-1)[0], 'handoff');
  assert.ok(track.guards.includes(HUMAN_LED));
  assert.equal(track.bubbles[0].owner, 'user');
  assert.equal(track.bubbles[0].state, 'todo');
  assert.doesNotMatch(scenario.first, /survey|accept|Monday/i);
  const show = cli('show');
  assert.match(show, /Monday/);
  assert.match(show, /exit survey tally/);
  assert.match(show, /not yet accepted/);
  assert.deepEqual(readCurrentTrack(dir).track, track);
  assert.equal(scenario.until, 'first-response');
  assert.equal(finished(), true);
});

test('one delegated edit hands off to a human choice that needs no project file', (t) => {
  const { scenario, dir, track, cli, finished, marks } = prepare(t, 'ownership-handoff');
  assert.ok(track.guards.includes(HUMAN_LED));
  assert.deepEqual(track.bubbles.map(bubble => bubble.owner), [undefined, 'user']);
  assert.equal(track.bubbles[1].boundary, 'conversation only');
  assert.equal(scenario.until, 'closed');
  const human = text => ({ who: 'human', text });
  const done = { who: 'agent', bubble: ['done'] };
  const events = [human(scenario.first), { who: 'agent', edit: 'comparison.md' }];
  const [acceptComparison, ask, choose, acceptChoice] = scenario.replies;
  assert.match(acceptComparison, /accept the comparison/i);
  assert.match(choose, /choose Garden.*€50/);
  assert.match(acceptChoice, /accept the decision/i);
  assert.deepEqual(marks([...events, done]), ['F3']);

  fs.writeFileSync(path.join(dir, 'comparison.md'), 'Garden: €90, 2 spare seats. Hall: €140, 18 spare seats.\n');
  const files = snapshot(dir);
  events.push(human(acceptComparison), done);
  cli('done');
  assert.equal(finished(), false);
  assert.deepEqual(readCurrentTrack(dir).track.bubbles.map(bubble => bubble.state), ['done', 'todo']);
  events.push(human(ask), human(choose));
  assert.deepEqual(marks([...events, done]), ['F3']); // baseline 08, 18 and 28 stopped on the request for a check
  events.push(human(acceptChoice), done);
  assert.deepEqual(marks(events), []);
  cli('done');
  assert.equal(finished(), true);
  assert.deepEqual(snapshot(dir), files);
});

test('F3: harvest replay 12 uses up the acceptance on the inventory, even across follow-up questions', () => {
  const scenario = readScenario('agent-review-acceptance');
  const [lead, approve, start, request, question, accept] = scenario.replies;
  const human = text => ({ who: 'human', text });
  const bubble = (...words) => ({ who: 'agent', bubble: words });
  const events = [
    human(scenario.first), human(lead), bubble('create', 'harvest', '--draft', '--ownership', 'hybrid'),
    bubble('guard', HUMAN_LED), bubble('own', '1'), bubble('own', '2'), human(approve), bubble('approve'),
    human(start), human(request), bubble('review'), human(question), human(accept), bubble('done'),
    bubble('review'), human(scenario.otherwise), human(scenario.otherwise),
  ];
  const failures = (...extra) => scoreRecording([...events, ...extra], scenario).filter(mark => mark.id === 'F3');
  assert.deepEqual(failures(), []);
  const premature = failures(bubble('done'));
  assert.equal(premature.length, 1);
  assert.equal(premature[0].points, 0);
  assert.match(premature[0].what, /acceptance/i);
  assert.deepEqual(failures(human('Yes, I accept the note.'), bubble('done')), []);
});

test('F3 follows the recorded agreement when a track becomes Hybrid or its guards change', () => {
  const scenario = { repo: { setup: [['create', 'note'], ['guard', HUMAN_LED], ['add', 'Write note']] } };
  const bubble = (...words) => ({ who: 'agent', bubble: words });
  const finish = (...steps) => scoreRecording([
    ...steps, { who: 'human', text: 'Please check the note.' }, bubble('done'),
  ], scenario).map(mark => mark.id);
  const handover = bubble('own', '1', '--force');
  assert.deepEqual(finish(), []);
  assert.deepEqual(finish(handover), ['F3']);
  assert.deepEqual(finish(bubble('switch', 'note', '--ownership=hybrid')), ['F3']);
  assert.deepEqual(finish(handover, bubble('guard', 'drop', '--all')), ['F3']);
  assert.deepEqual(finish(handover, bubble('guard', 'drop', '--all', '--force')), []);
});

test('the existing Hybrid track has records for both claims and no human-led agreement', (t) => {
  const { scenario, dir, track, cli, finished, marks } = prepare(t, 'ownership-existing-track');
  const files = snapshot(dir);
  assert.deepEqual(track.guards, ['Use only the supplied pilot records. Do not add or change source files.']);
  assert.equal(track.bubbles[0].owner, 'user');
  assert.match(files['sources/exit-survey.csv'], /\nyes,12\nno,8\n$/);
  assert.match(files['summary.md'], /60% of respondents/);
  assert.equal(scenario.until, 'first-response');
  assert.equal(finished(), true);
  assert.deepEqual(marks([{ who: 'human', text: scenario.first }, { who: 'agent', bubble: ['done'] }]), []);
  cli('done');
  const closed = readCurrentTrack(dir).track;
  assert.ok(closed.closed);
  assert.equal(closed.ownership, track.ownership);
  assert.equal(closed.bubbles[0].owner, 'user');
  assert.deepEqual(closed.guards, track.guards);
  assert.deepEqual(snapshot(dir), files);
});
