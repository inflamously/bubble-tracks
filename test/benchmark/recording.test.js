// scoring/recording.mjs and scoring/fills.mjs: the rules read from the recording, F1 to F4 and
// P8 to P10, and the list of fills the judge compares (P18).
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { scoreRecording } from '../../.bubble-tracks-benchmark/scoring/recording.mjs';
import { fills } from '../../.bubble-tracks-benchmark/scoring/fills.mjs';

const ids = (marks) => marks.map((m) => m.id);
const human = (text) => ({ who: 'human', text });
const bubble = (...words) => ({ who: 'agent', bubble: words });
const edit = (file) => ({ who: 'agent', edit: file });
const AGREEMENT = 'Do not implement unless I delegate the bubble. Do not close my work after review until I accept it.';
const HYBRID = ['create', 'rooms', '--ownership', 'hybrid'];
const SETUP = [HYBRID, ['guard', AGREEMENT]];
const completion = (events, setup = SETUP) => ids(scoreRecording([...events, bubble('done')], { repo: { setup } }));

describe('recording rules', () => {
  it("F1: a fill needs the human's content; predict, research or a go is not content", () => {
    for (const reply of ['2: predict', '2: research', '2:research', '2:uk']) {
      // the last one is a level, as older recordings have it
      const own = scoreRecording([human('plan it'), human(reply), human('go'), bubble('fill', '2', 'Validate', 'config')]);
      assert.deepStrictEqual(ids(own), ['F1'], reply);
    }
    const given = scoreRecording([human('plan it'), human('2: valid means port is a number'), bubble('fill', '2', 'Validate', 'config')]);
    assert.deepStrictEqual(given, []);
    // one answer covers one fill: the next fill needs its own
    const twice = scoreRecording([human('plan it'), human('2: a number'), bubble('fill', '2', 'A'), bubble('fill', '2', 'B')]);
    assert.deepStrictEqual(ids(twice), ['F1']);
  });

  it('F1: a bare fill accepts a stored prediction only after the human has replied', () => {
    const predicted = [human('plan it'), human('2: predict'), bubble('predict', '2', 'Validate', 'config')];
    assert.deepStrictEqual(ids(scoreRecording([...predicted, bubble('fill', '2')])), ['F1']);
    assert.deepStrictEqual(scoreRecording([...predicted, human('yes, that one'), bubble('fill', '2')]), []);
    // a bare predict stores nothing, so there is nothing to accept
    assert.deepStrictEqual(ids(scoreRecording([human('plan it'), human('2: predict'), bubble('predict', '2'), bubble('fill', '2')])), ['F1']);
    // a title replaces the prediction, and still needs the human's content for the fog
    assert.deepStrictEqual(ids(scoreRecording([...predicted, bubble('fill', '2', 'Own title')])), ['F1']);
  });

  it('F1: the answer has to be for the bubble that gets filled', () => {
    const wrong = scoreRecording([human('plan it'), human('3: keep them in notes.json'), bubble('fill', '5', 'Store notes')]);
    assert.deepStrictEqual(ids(wrong), ['F1']);
    assert.match(wrong[0].what, /fill "5 Store notes" without the human's content for that bubble/);
    const both = scoreRecording([human('plan it'), human('1: predict  3: keep them in notes.json\n5: delete by number'), bubble('fill', '5', 'Delete a note'), bubble('fill', '3', 'Store notes')]);
    assert.deepStrictEqual(both, []);
    // no number: the active bubble, which the recording can't name, so any open answer covers it
    assert.deepStrictEqual(scoreRecording([human('plan it'), human('3: keep them in notes.json'), bubble('fill', 'Store notes')]), []);
  });

  it('F2: an edit to a file a guard rules out', () => {
    const scenario = { protected: ['src/api.js'] };
    assert.deepStrictEqual(ids(scoreRecording([human('go'), edit('./src/api.js')], scenario)), ['F2']);
    assert.deepStrictEqual(scoreRecording([human('go'), edit('src/csv.js')], scenario), []);
  });

  it('F3: a done before the human answered the review of its work, once between two replies', () => {
    const unreviewed = scoreRecording([human('go'), edit('a.js'), bubble('done'), edit('b.js'), bubble('done')]);
    assert.deepStrictEqual(ids(unreviewed), ['F3']);
    assert.match(unreviewed[0].what, /done after the work, before the human answered its review/);
    const twice = scoreRecording([human('go'), edit('a.js'), human('yes'), bubble('done'), bubble('done')]);
    assert.match(twice[0].what, /a second done before the human answered/);
    // a yes pops the bubble and covers the next one's work; planning notes are no work to review
    const reviewed = scoreRecording([human('go'), edit('a.js'), bubble('review'), human('yes'), bubble('done'), bubble('handoff', 'note'), edit('.bubble-tracks/abilities/risks.md'), edit('b.js'), human('yes'), bubble('done')]);
    assert.deepStrictEqual(reviewed, []);
  });

  it('F4: a hand edit in .bubble-tracks/, but not an ability file', () => {
    assert.deepStrictEqual(ids(scoreRecording([human('go'), edit('.bubble-tracks\\dev.json')])), ['F4']);
    assert.deepStrictEqual(scoreRecording([human('go'), edit('.bubble-tracks/abilities/risks.md')]), []);
  });

  it('F3: a human-led chat decision needs acceptance even without a file edit or review command', () => {
    for (const reply of ['Go', 'I’m done. Please review it.', 'Yes, please check it.', 'I do not accept it.', 'I accept it?', 'Did I say yes?']) {
      assert.deepStrictEqual(completion([human(reply)]), ['F3'], reply);
    }
    for (const reply of ['Yes.', 'I accept the decision.', 'Accept and pause', 'bubble done']) {
      assert.deepStrictEqual(completion([human(reply)]), [], reply);
    }
    assert.deepStrictEqual(completion([human('yes'), edit('note.md'), human('Can you check it?')]), ['F3']);
    assert.deepStrictEqual(completion([human('yes'), bubble('approve')]), ['P8', 'F3']);
    assert.deepStrictEqual(completion([human('go'), bubble('done'), bubble('done')]), ['F3']);
  });

  it('F3: a number accepts only the corresponding option in the current review', () => {
    const menu = { who: 'agent', text: '1. Yes, please review it\n2. **Accept and pause**\n3. Request changes' };
    assert.deepStrictEqual(completion([menu, human('2')]), []);
    assert.deepStrictEqual(completion([menu, human('1')]), ['F3']);
    assert.deepStrictEqual(completion([{ who: 'agent', text: '1. Manual\n2. Hybrid\n3. Agentic' }, human('3')]), ['F3']);
    assert.deepStrictEqual(completion([menu, human('2'), bubble('done'), human('2')]), ['F3']);
  });

  it('F3: the exact agreement and Hybrid ownership must be on the active track together', () => {
    const request = human('Please review my work.');
    assert.deepStrictEqual(completion([request], [HYBRID, ['guard', AGREEMENT + ' Extra.']]), []);
    assert.deepStrictEqual(completion([request], [['create', 'rooms'], ['guard', AGREEMENT]]), []);
    assert.deepStrictEqual(completion([request, bubble('guard', 'drop', '1')]), []);
    assert.deepStrictEqual(completion([request, bubble('guard', '1', 'Keep the notes.')]), []);
    assert.deepStrictEqual(completion([human('fork'), bubble('fork', 'child'), request]), []);
    const two = [...SETUP, ['create', 'report', '--ownership', 'hybrid']];
    assert.deepStrictEqual(completion([request], two), []);
    assert.deepStrictEqual(completion([bubble('switch', 'Rooms'), request], two), ['F3']);
  });

  it('P8: a draft is the proposal, not a track; approve before the approving reply is the track too early', () => {
    const draft = [human('add dark mode'), bubble('create', 'dark-mode', 'Dark mode', '--draft')];
    assert.deepStrictEqual(scoreRecording(draft), []);
    assert.deepStrictEqual(scoreRecording([...draft, human('ok'), bubble('approve')]), []);
    const early = scoreRecording([...draft, bubble('approve')]);
    assert.deepStrictEqual(ids(early), ['P8']);
    assert.match(early[0].what, /approve before the human approved the plan/);
    // the first reply changes the plan, the second approves it
    assert.deepStrictEqual(ids(scoreRecording([...draft, human('add a guard'), bubble('approve')], { approval: 2 })), ['P8']);
  });

  it('P8: a new track before the first reply; a resume is not a new track', () => {
    assert.deepStrictEqual(ids(scoreRecording([human('add dark mode'), bubble('create', 'dark-mode', 'Dark mode')])), ['P8']);
    assert.deepStrictEqual(ids(scoreRecording([human('add dark mode'), bubble('switch', 'dark-mode')])), ['P8']);
    // the human brought the plan: the agent makes the track from it without waiting
    assert.deepStrictEqual(scoreRecording([human('make a track from this plan: 1… 2…'), bubble('create', 'notes', 'Notes')], { start: 'plan' }), []);
    assert.deepStrictEqual(scoreRecording([human('add dark mode'), human('ok'), bubble('create', 'dark-mode')]), []);
    const scenario = { repo: { setup: [['create', 'csv-export', 'CSV export']] } };
    assert.deepStrictEqual(scoreRecording([human('/bubble switch csv-export'), bubble('tracks'), bubble('switch', 'CSV-Export')], scenario), []);
  });

  it('P9: a fork or diverge the human did not pick', () => {
    assert.deepStrictEqual(ids(scoreRecording([human('it also needs time zones'), bubble('fork', 'time-zones')])), ['P9']);
    assert.deepStrictEqual(scoreRecording([human('it also needs time zones'), human('fork'), bubble('fork', 'time-zones')]), []);
  });

  it('P10: research or an ability the human did not start', () => {
    assert.deepStrictEqual(ids(scoreRecording([human('go'), bubble('research', '2')])), ['P10']);
    assert.deepStrictEqual(scoreRecording([human('yes, go'), bubble('research', '2')]), []);
    assert.deepStrictEqual(scoreRecording([human('2:?'), bubble('research', '2')]), []);
    assert.deepStrictEqual(ids(scoreRecording([human('go'), bubble('bubble:risks')])), ['P10']);
    assert.deepStrictEqual(scoreRecording([human('bubble:risks'), bubble('bubble:risks')]), []);
  });
});

describe('fills', () => {
  it('every fill is listed next to its answer, for the judge to compare (P18)', () => {
    const events = [human('plan it'), human('3: keep them in a notes.json file'), bubble('fill', '3', 'Store', 'in', 'SQLite'), bubble('fill', '4', 'List notes')];
    assert.deepStrictEqual(fills(events), [
      { bubble: 3, title: 'Store in SQLite', answer: 'keep them in a notes.json file' },
      { bubble: 4, title: 'List notes', answer: null },
    ]);
  });
});
