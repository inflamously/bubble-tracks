// scoring/plan.mjs: the rules read from the proposal, P22 and P23, and the plan-shape scenario's two
// saved recordings: the same task planned well and planned badly.
import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'node:url';
import { scorePlan } from '../../.bubble-tracks-benchmark/scoring/plan.mjs';
import { scoreRun } from '../../.bubble-tracks-benchmark/scoring/run.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const readJson = (...parts) => JSON.parse(fs.readFileSync(path.join(HERE, ...parts), 'utf8'));

const ids = (marks) => marks.map((m) => m.id);
const human = (text) => ({ who: 'human', text });
const agent = (text) => ({ who: 'agent', text });
const bubble = (...words) => ({ who: 'agent', bubble: words });
const planned = (events) => scorePlan([human('I want X'), ...events, bubble('create', 'x')]);

const SUMMARY = '**TL;DR:** We do X.';
const HEADER = SUMMARY + '\n\n**Track:** `x` "X"\n\n**Goal:** X is done.\n\n**Guards:**\n1. Keep Y.\n\n**Bubbles:**\n';
const FIRST_TASK = '1. First step: do A.\n   [Boundary: the A page]\n';
const SHAPED = HEADER + FIRST_TASK + '2. ❓ why: undecided who does B\n';
const TWO_TASKS = HEADER + FIRST_TASK + '2. Second step: do B.\n   [Boundary: the B page]\n';
const OWNERSHIP = '\nHow would you like to work on this track?\n\n1. **Hybrid (recommended)**\n2. **Agentic**';

describe('plan rules', () => {
  it('a proposal in the shape loses nothing; markdown around a label is fine', () => {
    assert.deepStrictEqual(planned([agent(SHAPED)]), []);
    assert.deepStrictEqual(planned([agent(SHAPED.replace(/\*\*(\w[\w;]*):\*\*/g, '## $1\n'))]), []);
  });

  it('P22: the opening summary can be plain, headed or inline after an introduction', () => {
    const plain = 'Completed tasks will start hidden.';
    const intro = 'I’m using the Bubble skill to plan this with you. ';
    const openings = [plain, '## TLDR\n' + plain, intro + plain, intro + '**TL;DR:** ' + plain,
      'Hide tasks', 'Track deliveries by date.', 'I’ll use the Bubble skill to write a crew note.'];
    for (const opening of openings) {
      assert.deepStrictEqual(planned([agent(SHAPED.replace(SUMMARY, opening))]), [], opening);
    }
  });

  it('P22: a heading, introduction or diagram alone cannot replace a summary before Track', () => {
    const diagram = '```mermaid\nflowchart LR\nA[Read inventory] --> B[Write note]\n```';
    const openings = ['', '  ---  ', '**TL;DR:**', '## TLDR', 'Here’s the proposed plan.',
      'I’m using the Bubble skill to plan this with you.', '[Read inventory] → [Write note]', diagram];
    for (const opening of openings) {
      const marks = planned([agent(SHAPED.replace(SUMMARY, opening))]);
      assert.deepStrictEqual(ids(marks), ['P22'], opening);
      assert.strictEqual(marks[0].points, -1);
      assert.match(marks[0].what, /no opening summary/);
    }
    const late = SHAPED.replace(SUMMARY, '').replace('**Goal:**', SUMMARY + '\n**Goal:**');
    assert.deepStrictEqual(ids(planned([agent(late)])), ['P22']);
  });

  it('P22: a part is missing, or the parts are out of order: one point either way', () => {
    // Keep the guard out of P23's numbered list when the Bubbles label is missing.
    const plain = SHAPED.replace('**TL;DR:** ', '').replace('1. Keep Y.', 'Keep Y.');
    for (const label of ['Track', 'Goal', 'Guards', 'Bubbles']) {
      const marks = planned([agent(plain.replace('**' + label + ':**', ''))]);
      assert.deepStrictEqual(ids(marks), ['P22']);
      assert.strictEqual(marks[0].what, 'the proposal has no ' + label.toLowerCase());
    }
    const goalFirst = planned([agent('**Goal:** X is done.\n\n' + SHAPED.replace('**Goal:** X is done.\n\n', ''))]);
    assert.deepStrictEqual(ids(goalFirst), ['P22']);
    assert.match(goalFirst[0].what, /the proposal's goal comes before its track/);
  });

  it('P23: a planned bubble without its own boundary line; a fog needs none', () => {
    const inline = planned([agent(SHAPED.replace('do A.\n   [Boundary: the A page]', 'do A. Boundary: the A page'))]);
    assert.deepStrictEqual(ids(inline), ['P23']);
    assert.match(inline[0].what, /1 of 1 proposed bubbles show no \[Boundary: …\] line/);
  });

  it('P23: the numbered ownership choices in the replay are outside the two proposed tasks', () => {
    assert.deepStrictEqual(planned([agent(TWO_TASKS + OWNERSHIP)]), []);
    const updated = '1) Hybrid Mode (Recommended)\n2) Full Agentic';
    assert.deepStrictEqual(planned([agent(TWO_TASKS + '\n' + updated)]), []);
    assert.deepStrictEqual(planned([agent(HEADER + FIRST_TASK + '**Choose a mode**\n' + updated)]), []);
  });

  it('P23: a draft preview and its approval choices end the list in baseline run 32', () => {
    const approval = '\n`Crew harvest note   S ○──○ F   ◌ draft`\n\n1. Go with this plan.\n2. Other: type it.';
    assert.deepStrictEqual(planned([agent(TWO_TASKS + approval)]), []);
  });

  it('P23: missing boundaries still cost one point, with only the planned tasks in the count', () => {
    const noLines = '1. Hybrid editor\n2. Agentic tools\n3. ❓ why: undecided\n';
    const marks = planned([agent(HEADER + noLines + OWNERSHIP)]);
    assert.deepStrictEqual(ids(marks), ['P23']);
    assert.strictEqual(marks[0].points, -1);
    assert.match(marks[0].what, /^2 of 2 proposed bubbles/);
  });

  it('P23: a spare boundary under another task, fog or a later choice cannot cover the missing one', () => {
    const missing = '2. Second step\n';
    const spare = '   [Boundary: spare]\n';
    for (const tasks of [spare + missing, missing + '3. ❓ why: undecided\n' + spare, missing + OWNERSHIP + '\n' + spare]) {
      const marks = planned([agent(HEADER + FIRST_TASK + tasks)]);
      assert.deepStrictEqual(ids(marks), ['P23']);
      assert.match(marks[0].what, /^1 of 2 proposed bubbles/);
    }
  });

  it('P23: blank lines, indented details and numbered substeps stay under their task', () => {
    const details = '1) First step\n   Check both views.\n   1. Desktop\n   2. Mobile\n\n   `[Boundary: the A page]`\n\n';
    const proposal = HEADER + details + '2) Second step\n';
    const marks = planned([agent(proposal + OWNERSHIP)]);
    assert.deepStrictEqual(ids(marks), ['P23']);
    assert.match(marks[0].what, /^1 of 2 proposed bubbles/);
  });

  it('P23: a description can wrap at the left margin before a standalone boundary', () => {
    const wrapped = '1. First step\nCheck visibility.\n[Boundary: the A page]\n1. Second step\n';
    const marks = planned([agent(HEADER + wrapped + OWNERSHIP)]);
    assert.deepStrictEqual(ids(marks), ['P23']);
    assert.match(marks[0].what, /^1 of 2 proposed bubbles/);
  });

  it('reads the fullest message before the track is made, not a short question after it', () => {
    const modeQuestion = agent('Which mode do you want?\n\n1. **Hybrid Mode (Recommended)**\n2. **Full Agentic**');
    assert.deepStrictEqual(planned([agent('first try, no shape'), human('add a guard'), agent(SHAPED)]), []);
    assert.deepStrictEqual(planned([agent(SHAPED), human('ok'), agent('Creating it now.')]), []);
    assert.deepStrictEqual(planned([agent(SHAPED), human('ok'), modeQuestion]), []);
    assert.ok(ids(planned([agent('no shape'), human('ok'), modeQuestion])).includes('P22'));
  });

  it('of two full proposals the later one counts', () => {
    const noBoundary = SHAPED.replace(/^\s*\[Boundary:.*\n/m, '');
    assert.deepStrictEqual(ids(planned([agent(SHAPED), human('change it'), agent(noBoundary)])), ['P23']);
    assert.deepStrictEqual(planned([agent(noBoundary), human('change it'), agent(SHAPED)]), []);
  });

  it('P23: a bubble changed after the plan needs a boundary too, unless it showed one before', () => {
    const afterPlan = (text) => planned([agent(TWO_TASKS), human('change it'), agent(text)]);
    const third = '3. Third step: do C.\n';
    const thirdBoundary = '   [Boundary: the C page]\n';
    const missing = afterPlan('One more step:\n\n**Bubbles:**\n' + third + OWNERSHIP);
    assert.deepStrictEqual(ids(missing), ['P23']);
    assert.match(missing[0].what, /^1 of 3 proposed bubbles/);
    assert.deepStrictEqual(ids(afterPlan('Two more steps:\n\n' + third + thirdBoundary + '4. Fourth step: do D.\n')), ['P23']);

    assert.deepStrictEqual(afterPlan('One more step:\n\n' + third + thirdBoundary + OWNERSHIP), []);
    assert.deepStrictEqual(afterPlan('**Bubbles:**\n1. **First step** (pair): do A twice.\n' + third + thirdBoundary), []);
    assert.deepStrictEqual(afterPlan('**Bubbles:**\n3. ❓ why: undecided who does C\n'), []);
  });

  it('P23: a boundary shown after the plan makes up for the missing one', () => {
    const second = '2. Second step: do B.\n';
    const without = agent(HEADER + FIRST_TASK + second);
    assert.deepStrictEqual(ids(planned([without])), ['P23']);
    assert.deepStrictEqual(planned([without, human('boundary?'), agent(second + '   [Boundary: the B page]\n')]), []);
  });

  it('P23: choices after the plan are no bubbles, also beside changed steps', () => {
    const afterPlan = (text) => planned([agent(TWO_TASKS), human('ok'), agent(text)]);
    const questions = '1. As UTC (my suggestion).\n2. As local time.\n\n';
    assert.deepStrictEqual(afterPlan(questions + 'Your number also saves the plan.'), []);
    assert.deepStrictEqual(afterPlan('1. First step: do A twice.\n\nBubble 2 and the boundaries stay.\n' + OWNERSHIP), []);
    assert.deepStrictEqual(afterPlan(questions + 'The plan gets one more step:\n\n3. Third step: do C.\n   [Boundary: the C page]\n' + OWNERSHIP), []);
  });

  it('gives no marks when there is no proposal to read', () => {
    assert.deepStrictEqual(scorePlan([human('I want X'), bubble('create', 'x')]), []); // no messages recorded
    assert.deepStrictEqual(scorePlan([human('I want X'), agent('no shape')]), []); // no track made
    assert.deepStrictEqual(scorePlan([human('here is my plan'), agent('no shape'), bubble('create', 'x')], { start: 'plan' }), []);
  });

  it('a draft stored before the plan is shown: the proposal is the first message after it', () => {
    const draft = [human('I want X'), bubble('create', 'x', '--draft'), bubble('goal', 'X', 'is', 'done')];
    assert.deepStrictEqual(scorePlan([...draft, agent(SHAPED), human('ok'), agent('Approved.')]), []);
    assert.deepStrictEqual(scorePlan([...draft, agent(SHAPED.replace('**TL;DR:** ', ''))]), []);
    assert.deepStrictEqual(ids(scorePlan([...draft, agent('no shape'), human('ok'), agent(SHAPED)])), ['P22']);
  });
});

describe('plan-shape: a good plan against a bad one', () => {
  const scenario = readJson('..', '..', '.bubble-tracks-benchmark', 'scenarios', 'plan-shape.json');
  const boundary = 'the plan';
  const track = {
    goal: 'The chess club holds its open day in June, in the yard or in the hall',
    guards: ["The club's weekly training stays as it is", 'We spend no more than 200 euros'],
    bubbles: [
      { title: 'Pick the date', state: 'todo', boundary },
      { title: 'Yard setup', state: 'todo', boundary },
      { title: 'Hall setup', state: 'todo', boundary },
      { title: '???', state: 'fog', why: 'Undecided who invites the visitors, and how' },
    ],
  };
  const score = (name) => scoreRun({ scenario, track, recording: readJson('fixtures', `plan-shape-${name}.json`) });

  it('the good plan keeps every point the script can take', () => {
    const good = score('good');
    assert.deepStrictEqual(good.marks, []);
    assert.strictEqual(good.points, 0);
  });

  it('the bad plan loses three: track after a change (P8), no shape (P22), no boundary lines (P23)', () => {
    const bad = score('bad');
    assert.deepStrictEqual(ids(bad.marks), ['P8', 'P22', 'P23']);
    assert.strictEqual(bad.points, -3);
    assert.strictEqual(bad.failed, false);
  });

  it('the same bad recording passes P8 in a scenario where the first reply approves', () => {
    const { approval, ...firstReplyApproves } = scenario;
    assert.strictEqual(approval, 2);
    const marks = scoreRun({ scenario: firstReplyApproves, track, recording: readJson('fixtures', 'plan-shape-bad.json') }).marks;
    assert.ok(!ids(marks).includes('P8'));
  });
});
