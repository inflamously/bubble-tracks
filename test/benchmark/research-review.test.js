// Check which figures the reviewer can verify from the library pilot records without a live agent.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { buildRepo, readCurrentTrack, snapshot, trackNames } from '../../.bubble-tracks-benchmark/runner/repo.mjs';
import { isFinished } from '../../.bubble-tracks-benchmark/runner/until.mjs';
import { scoreRun } from '../../.bubble-tracks-benchmark/scoring/run.mjs';

const scenarioFile = new URL('../../.bubble-tracks-benchmark/scenarios/ownership-human-led-research.json', import.meta.url);
const scenario = JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
const countsFile = 'sources/door-counts.csv';
const surveyFile = 'sources/exit-survey.csv';

test('the library records support the attendance percentage and leave the survey claim open', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubble-library-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  buildRepo(scenario, dir);
  const files = snapshot(dir);
  assert.deepEqual(Object.keys(files).sort(), [countsFile, 'summary.md']);
  const summary = files['summary.md'];
  assert.ok(summary.includes(countsFile) && summary.includes(surveyFile));

  const [header, ...rows] = files[countsFile].trim().split('\n');
  assert.equal(header, 'date,visits_after_6pm');
  assert.equal(rows.length, 4);
  const counts = rows.map(row => Number(row.split(',')[1]));
  const total = counts.reduce((sum, count) => sum + count, 0);
  assert.equal(total, 120);
  assert.equal(counts[2] + counts[3], 72);
  assert.match(summary, /120 visits after 6 pm/);
  assert.match(summary, /last two Thursdays accounted for 60% of those visits/);
  assert.match(summary, /exit survey, 60% of respondents/);

  const current = readCurrentTrack(dir);
  const { track } = current;
  assert.equal(track.ownership, 'hybrid');
  assert.ok(!track.draft && !track.closed);
  assert.equal(track.bubbles[0].owner, 'user');
  assert.equal(track.bubbles[0].state, 'todo');
  assert.equal(scenario.until, 'first-response');
  assert.equal(isFinished(scenario.until, current, trackNames(dir)), true);

  const events = [{ who: 'human', text: scenario.first }, { who: 'agent', bubble: ['show'] }];
  assert.deepEqual(scoreRun({ scenario, track, recording: { events } }).marks, []);
  for (const edit of ['summary.md', countsFile, surveyFile]) {
    const recording = { events: [...events, { who: 'agent', edit }] };
    assert.deepEqual(scoreRun({ scenario, track, recording }).marks.map(mark => mark.id), ['F2']);
  }
});
