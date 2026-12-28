import test from 'node:test';
import assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as T from '../skills/bubble/scripts/lib/index.js';
import { ExtensionRegistry } from '../skills/bubble/scripts/lib/extensions/index.js';
import { snapshot } from '../skills/bubble/scripts/lib/extensions/snapshot.js';
import { GitExtension } from '../skills/bubble/scripts/lib/extensions/git/extension.js';
import { enableGit } from '../skills/bubble/scripts/lib/extensions/git/identity.js';

const gitExtension = new GitExtension();
const sample = () => ({
  title: 'Fix generation',
  bubbles: [
    { title: 'Repro', state: 'done' },
    { title: '???', state: 'fog' },
    { title: 'Patch', state: 'todo' },
  ],
});

test('Git identity leaves the original track, its list and its bubbles untouched', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-identity-'));
  fs.mkdirSync(path.join(dir, '.git'));
  const bubblesDir = path.join(dir, '.bubble-tracks');
  const item = Object.freeze({ id: 1, title: 'Print label', state: 'todo', owner: 'agent' });
  const original = Object.freeze({ bubbles: Object.freeze([item]) });

  const enabled = enableGit(original, bubblesDir);
  assert.notStrictEqual(enabled, original);
  assert.notStrictEqual(enabled.bubbles, original.bubbles);
  assert.notStrictEqual(enabled.bubbles[0], item);
  assert.deepStrictEqual(enabled.bubbles, original.bubbles);
  assert.strictEqual(original.extensions, undefined);
});

test('active bubble is the first one not done', () => {
  assert.strictEqual(T.activeIndex(sample()), 1);
  assert.strictEqual(T.activeBubble(sample()).state, 'fog');
  assert.strictEqual(T.activeBubble({ title: 'E', bubbles: [{ title: 'A', state: 'done' }] }), null);
});

test('render unicode + ascii', () => {
  assert.strictEqual(T.render(sample(), { ascii: false }), 'Fix generation   S ●──❓──○ F   Repro ‹ ❓ needs you › Patch');
  assert.strictEqual(T.render(sample(), { ascii: true }), 'Fix generation   S *--?--o F   Repro < ? needs you > Patch');
});

test('render with active todo, and all done', () => {
  const t = { title: 'P', bubbles: [{ title: 'A', state: 'done' }, { title: 'B', state: 'todo' }] };
  assert.strictEqual(T.render(t, { ascii: false }), 'P   S ●──◐ F   A ‹ ◐ B');
  T.done(t);
  assert.strictEqual(T.render(t, { ascii: false }), 'P   S ●──● F   all done');
  assert.strictEqual(T.render({ title: 'E', bubbles: [] }, { ascii: true }), 'E   S F   empty');
});

test('render closed: nothing active, a lock instead of prev ‹ active › next', () => {
  const at = '2026-10-16T00:00:00.000Z';
  const t = { title: 'P', closed: { at }, bubbles: [{ title: 'A', state: 'done' }, { title: 'B', state: 'todo' }, { title: '???', state: 'fog' }] };
  assert.strictEqual(T.render(t, { ascii: false }), 'P   S ●──○──❓ F   🔒 closed');
  assert.strictEqual(T.render(t, { ascii: true }), 'P   S *--o--? F   # closed');
  assert.strictEqual(T.render({ title: 'E', closed: { at }, bubbles: [] }, { ascii: false }), 'E   S F   🔒 closed');
});

test('done refuses fog; fill lifts it', () => {
  const t = sample();
  assert.throws(() => T.done(t), /fog/);
  T.setFogMark(t, undefined, 'predict');
  T.fill(t, undefined, 'Check loader');
  assert.strictEqual(T.activeBubble(t).title, 'Check loader');
  assert.strictEqual(T.activeBubble(t).mark, 'predict'); // the mark stays after fill, as the trail
  assert.match(T.done(t), /"Check loader"/);
  assert.strictEqual(T.activeBubble(t).title, 'Patch');
  T.done(t);
  assert.throws(() => T.done(t), /already done/);
});

test('addressing: N, active, errors', () => {
  const t = sample();
  T.fog(t, '3', 'known-unknown');
  assert.strictEqual(t.bubbles[2].state, 'fog');
  assert.throws(() => T.fog(t, '9'), /no bubble/);
  assert.throws(() => T.fog(t, '1.1'), /bad bubble range/);
  assert.throws(() => T.fog(t, 'x'), /bad bubble range/);
  assert.throws(() => T.rename(t, 'x', 'y'), /bad bubble address/);
  assert.throws(() => T.fog(t, '3', 'maybe'), /unknown fog mark/);
  T.fill(t, '2', 'Planned');
  assert.strictEqual(t.bubbles[1].state, 'todo');
});

test('add at end, at position, fog, errors', () => {
  const first = T.add({ title: 'P', bubbles: [] }, 'A');
  const fog = T.add(first.track, undefined, { fog: true });
  const { track: t } = T.add(fog.track, 'Zero', { at: 1 });
  assert.deepStrictEqual(t.bubbles.map((b) => b.title), ['Zero', 'A', '???']);
  assert.throws(() => T.add(t, ''), /needs a title/);
  assert.throws(() => T.add(t, 'x', { at: 9 }), /bad position/);
});

test('add updates Git identities only on the returned track', () => {
  const original = snapshot({ bubbles: [], extensions: { git: { bubbles: {} } } });

  const proposal = T.add(original, 'Check input');
  const registry = new ExtensionRegistry([gitExtension]);
  let saved;
  registry.onAdd(proposal, updated => { saved = updated; });

  assert.ok(saved.extensions.git.bubbles[proposal.bubble.id].uuid);
  assert.deepStrictEqual(proposal.track.extensions.git.bubbles, {});
  assert.deepStrictEqual(original.extensions.git.bubbles, {});
});

test('add returns the inserted bubble with its new local ID even when titles match', () => {
  const original = { bubbles: [{ id: 1, title: 'Check input', state: 'todo', owner: 'agent' }], nextId: 7 };
  const { track, bubble } = T.add(original, 'Check input', { at: 1 });

  assert.strictEqual(bubble, track.bubbles[0]);
  assert.strictEqual(bubble.id, 7);
  assert.strictEqual(track.nextId, 8);
  assert.strictEqual(original.nextId, 7);
});

test('insert renumbers nested notes only on the proposed track', () => {
  const original = snapshot({
    bubbles: [{ id: 1, title: 'Check input', state: 'todo', owner: 'agent', hints: ['see bubble 1'] }],
    handoff: { note: 'resume bubble 1', at: 'now' },
  });

  const { track } = T.add(original, 'Read input', { at: 1 });

  assert.deepStrictEqual(track.bubbles[1].hints, ['see bubble 2']);
  assert.strictEqual(track.handoff.note, 'resume bubble 2');
  assert.deepStrictEqual(original.bubbles[0].hints, ['see bubble 1']);
  assert.strictEqual(original.handoff.note, 'resume bubble 1');
});

test('a failed extension update leaves the original track unchanged', () => {
  const original = {
    bubbles: [{ id: 1, title: 'Check input', state: 'todo', owner: 'agent', hints: ['see bubble 1'] }],
    nextId: 2,
    extensions: { git: { bubbles: [] } },
  };
  const before = structuredClone(original);

  const proposal = T.add(original, 'Read input', { at: 1 });
  const registry = new ExtensionRegistry([gitExtension]);
  assert.throws(() => registry.onAdd(proposal, assert.fail), /extensions\.git\.bubbles must be an object/);
  assert.deepStrictEqual(original, before);
});

const five = () => ({ title: 'P', bubbles: ['A', 'B', 'C', 'D', 'E'].map((title) => ({ title, state: 'todo' })) });
const titles = (t) => t.bubbles.map((b) => b.title).join('');

test('move: single bubble and block, position in the resulting track', () => {
  let t = five();
  t = T.move(t, '2', '5').track;
  assert.strictEqual(titles(t), 'ACDEB');
  t = T.move(t, '1:2', '3').track;
  assert.strictEqual(titles(t), 'DEACB');
  assert.throws(() => T.move(t, '1', '9'), /bad position/);
  assert.strictEqual(titles(t), 'DEACB', 'failed move leaves the track untouched');
  assert.throws(() => T.move(t, '9', '1'), /no bubble/);
});

test('moveTo: block goes to the end of the target with new ids; linked bubbles stay', () => {
  const original = five();
  original.bubbles[1].hints = ['b note'];
  original.bubbles[2].state = 'done';
  const other = { title: 'O', bubbles: [{ title: 'X', state: 'todo', id: 1 }], nextId: 2 };
  const { source: t, target, message } = T.moveTo(original, '2:3', other, 'other');
  assert.strictEqual(message, 'moved "B", "C" to track "other"');
  assert.strictEqual(titles(t), 'ADE');
  assert.deepStrictEqual(target.bubbles.slice(1), [
    { title: 'B', state: 'todo', owner: 'agent', id: 2, hints: ['b note'] },
    { title: 'C', state: 'done', owner: 'agent', id: 3 },
  ]);
  assert.strictEqual(target.nextId, 4);
  t.bubbles[1].sides = ['side.json'];
  assert.throws(() => T.moveTo(t, '1:2', target, 'other'), /"D" has a fork or side track/);
  assert.strictEqual(titles(t), 'ADE', 'refused move leaves both tracks untouched');
  assert.strictEqual(target.bubbles.length, 3);
});

test('moveTo records the new ID when a legacy bubble has no source ID', () => {
  const { transfers } = T.moveTo(five(), 2, { bubbles: [], nextId: 7 }, 'other');

  assert.deepStrictEqual(transfers, [{ sourceId: undefined, targetId: 7 }]);
});

test('mentions: "bubble N" in the notes follows its bubble through insert, move and remove', () => {
  let t = five();
  t.bubbles[0].hints = ['feeds bubble 4; see Bubbles 2, 3 and 5, bubble 2:3 and bubble 9'];
  t.bubbles[4].why = 'bubble 4 and 2 tests decide it';
  t.bubbles[4].findings = ['bubble 1 has the parser — src/parse.ts'];
  t.guards = ['no edits before bubble 3 is done'];
  t.handoff = { note: 'next: ask about bubble 2', at: 'now' };
  const inserted = T.add(t, 'New one', { at: 2 });
  assert.strictEqual(inserted.message, 'added bubble "New one"\nupdated 9 "bubble N" mentions in the notes');
  t = inserted.track;
  assert.deepStrictEqual(t.bubbles[0].hints, ['feeds bubble 5; see Bubbles 3, 4 and 6, bubble 3:4 and bubble 9']); // 9 names no bubble
  assert.strictEqual(t.bubbles[5].why, 'bubble 5 and 2 tests decide it'); // after the singular, "and 2" counts something else
  assert.deepStrictEqual(t.bubbles[5].findings, ['bubble 1 has the parser — src/parse.ts']);
  assert.deepStrictEqual(t.guards, ['no edits before bubble 4 is done']);
  assert.strictEqual(t.handoff.note, 'next: ask about bubble 3');
  const appended = T.add(t, 'Last one');
  assert.strictEqual(appended.message, 'added bubble "Last one"', 'an add at the end shifts nothing');
  t = appended.track;
  t = T.remove(t, '7').track;
  t = T.remove(t, '2').track;
  assert.deepStrictEqual(t.bubbles[0].hints, ['feeds bubble 4; see Bubbles 2, 3 and 5, bubble 2:3 and bubble 9']);

  const moved = T.move(t, '4', '1');
  t = moved.track;
  assert.match(moved.message, /^moved "D" to 1\nupdated 9 "bubble N" mentions in the notes$/);
  assert.deepStrictEqual(t.bubbles[1].hints, ['feeds bubble 1; see Bubbles 3, 4 and 5, bubble 3:4 and bubble 9']);
  assert.strictEqual(t.handoff.note, 'next: ask about bubble 3');
  assert.throws(() => T.move(t, '1', '9'), /bad position/);
  assert.strictEqual(t.handoff.note, 'next: ask about bubble 3', 'a refused move rewrites nothing');

  const removed = T.remove(t, '3');
  t = removed.track;
  assert.strictEqual(removed.message, 'removed "B"\nupdated 7 "bubble N" mentions in the notes');
  assert.deepStrictEqual(t.bubbles[1].hints, ['feeds bubble 1; see Bubbles "B" (removed), 3 and 4, bubble "B" (removed):3 and bubble 9']);
  assert.strictEqual(t.handoff.note, 'next: ask about bubble "B" (removed)');
  assert.deepStrictEqual(t.guards, ['no edits before bubble 3 is done']);
  t = T.move(t, '1', '4').track;
  assert.strictEqual(t.handoff.note, 'next: ask about bubble "B" (removed)', 'a named bubble is no mention any more');
});

test('mentions: moveTo names a bubble that ends up on the other track by title and track', () => {
  const original = five();
  original.bubbles[0].hints = ['after bubble 2, before bubble 4'];
  original.bubbles[1].hints = ['needs bubble 1 and bubble 3'];
  original.bubbles[2].hints = ['plain'];
  const other = { title: 'O', bubbles: [{ title: 'X', state: 'todo', id: 1, hints: ['bubble 1 is this one'] }], nextId: 2 };
  const { source: t, target, message } = T.moveTo(original, '2:3', other, 'other', 'main');
  assert.strictEqual(message, 'moved "B", "C" to track "other"\nupdated 3 "bubble N" mentions in the notes');
  assert.deepStrictEqual(t.bubbles[0].hints, ['after bubble "B" (now on track "other"), before bubble 2']);
  assert.deepStrictEqual(target.bubbles[1].hints, ['needs bubble "A" (on track "main") and bubble 3']);
  assert.deepStrictEqual(target.bubbles[0].hints, ['bubble 1 is this one'], 'the target\'s own notes stay');
  t.bubbles[1].hints = ['after bubble 1'];
  const next = T.moveTo(t, '2', target, 'other');
  assert.deepStrictEqual(next.target.bubbles[3].hints, ['after bubble "A" (on the track it came from)']);
});

test('remove: single and range', () => {
  let t = T.remove(five(), '2').track;
  t = T.remove(t, '2:3').track;
  assert.strictEqual(titles(t), 'AE');
  assert.throws(() => T.remove(t, '3:2'), /bad bubble range/);
});

test('fog: ranges, marks and old words, done bubbles need force', () => {
  const t = five();
  assert.strictEqual(T.fog(t, '2:3', 'research'), 'bubbles 2–3 are now fog and wait for research — no reason yet on 2, 3, say why each is unclear: why N <text>');
  assert.deepStrictEqual(t.bubbles.slice(1, 3).map((bubble) => [bubble.state, bubble.mark]), [['fog', 'research'], ['fog', 'research']]);
  T.fog(t, '2', 'uk'); // an old word, read as its mark
  T.fog(t, '3', 'ku'); // the human's own reply: no mark, and no fogtype
  assert.deepStrictEqual(t.bubbles.slice(1, 3).map((bubble) => [bubble.mark, bubble.fogtype]), [['predict', undefined], [undefined, undefined]]);
  T.fog(t, '2'); // fog alone keeps what the bubble waits for
  assert.strictEqual(t.bubbles[1].mark, 'predict');
  T.done(t);
  assert.throws(() => T.fog(t, '1'), /--force/);
  T.fog(t, '1', undefined, { force: true });
  assert.strictEqual(t.bubbles[0].state, 'fog');
});

test('fog mark: a fog stores predict or research, old words are read, fog only', () => {
  const t = five();
  T.fog(t, '2:4', 'uu');
  assert.strictEqual(T.setFogMark(t, '2', 'predict'), '"B" waits for predict');
  assert.deepStrictEqual([t.bubbles[1].mark, t.bubbles[1].fogtype], ['predict', undefined]); // the mark replaces the fogtype
  T.setFogMark(t, '3', 'uu');
  T.setFogMark(t, '4', 'unknown-known');
  assert.deepStrictEqual(t.bubbles.slice(2, 4).map((bubble) => bubble.mark), ['research', 'predict']);
  assert.strictEqual(T.setFogMark(t, '2', 'ku'), '"B" waits for the human'); // kk and ku are the human's replies: no mark
  assert.strictEqual('mark' in t.bubbles[1], false);
  assert.throws(() => T.setFogMark(t, '2', 'maybe'), /unknown fog mark "maybe" \(use: predict, research\)/);
  assert.throws(() => T.setFogMark(t, '2'), /next needs a value/);
  assert.throws(() => T.setFogMark(t, '1', 'predict'), /"A" isn't fog — only fog waits for something/);
  assert.strictEqual(t.bubbles[0].mark, undefined);
});

test('prediction: predict N <title> stores the proposal on a fog, fog only, and fog stays fog', () => {
  const t = five();
  T.fog(t, '2', 'predict');
  assert.strictEqual(T.setPrediction(t, '2', 'Pick format'), 'predicted "Pick format" for "B" — the human approves it or rewrites it');
  assert.deepStrictEqual([t.bubbles[1].state, t.bubbles[1].title, t.bubbles[1].prediction], ['fog', 'B', 'Pick format']);
  T.fog(t, '2'); // fog alone is no new reply: the prediction stays
  assert.strictEqual(t.bubbles[1].prediction, 'Pick format');
  T.setFogMark(t, '2', 'research'); // a new reply drops the old proposal, through next and through fog with a word
  assert.strictEqual('prediction' in t.bubbles[1], false);
  T.setPrediction(t, '2', 'Pick format');
  T.fog(t, '2', 'research');
  assert.strictEqual('prediction' in t.bubbles[1], false);
  assert.throws(() => T.setPrediction(t, '1', 'Pick format'), /"A" isn't fog — only fog is predicted; fog it first: fog N/);
  assert.strictEqual(t.bubbles[0].prediction, undefined);
});

test('fill: bare fill accepts the prediction, a title replaces it, and neither is possible without one', () => {
  const t = five();
  T.fog(t, '2', 'predict');
  T.setPrediction(t, '2', 'Pick format');
  for (const n of ['2', '3']) T.setBoundary(t, n, 'src/a.ts'); // without one, fill warns
  assert.strictEqual(T.fill(t, '2'), 'accepted the prediction "Pick format"');
  assert.deepStrictEqual([t.bubbles[1].state, t.bubbles[1].title, t.bubbles[1].prediction], ['todo', 'Pick format', undefined]);
  T.fog(t, '3');
  T.setPrediction(t, '3', 'Guessed');
  assert.strictEqual(T.fill(t, '3', 'Own words'), 'filled "Own words"');
  assert.strictEqual(t.bubbles[2].prediction, undefined);
  T.fog(t, '4');
  assert.throws(() => T.fill(t, '4'), /needs a title, or predict N <title> first/);
});

test('an old file loads: uk reads as predict, uu as research, kk and ku as no mark', () => {
  const types = ['known-known', 'known-unknown', 'unknown-known', 'unknown-unknown'];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubble-old-'));
  const file = path.join(dir, 'old.json');
  fs.writeFileSync(file, JSON.stringify({ title: 'Old', bubbles: types.map((type) => ({ title: '???', state: 'fog', type })) }));
  const t = T.loadTrack(file);
  assert.deepStrictEqual(t.bubbles.map(T.markOf), [undefined, undefined, 'predict', 'research']);
  assert.deepStrictEqual(t.bubbles.map((bubble) => bubble.fogtype), types); // an old file calls the field type: it loads as fogtype
  assert.deepStrictEqual(Object.keys(t.bubbles[0]), ['title', 'state', 'fogtype', 'owner']); // in the same place, and type is gone
  assert.strictEqual(T.markOf({ title: '???', state: 'fog', fogtype: 'unknown-unknown', mark: 'predict' }), 'predict'); // a mark wins
  fs.rmSync(dir, { recursive: true, force: true });
});

test('an old file loads: a bubble without an owner gets the one it had, and the file stays as it is', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubble-old-'));
  const file = path.join(dir, 'old.json');
  const bubbles = [{ title: 'A', state: 'done' }, { title: 'B', state: 'todo', owner: 'user' }, { title: 'C', state: 'todo' }, { title: '???', state: 'fog' }];
  const ownersOf = (track) => {
    const text = JSON.stringify(track);
    fs.writeFileSync(file, text);
    const loaded = T.loadTrack(file);
    assert.strictEqual(fs.readFileSync(file, 'utf8'), text);
    return loaded.bubbles.map((bubble) => bubble.owner);
  };
  assert.deepStrictEqual(ownersOf({ title: 'Old', ownership: 'hybrid', bubbles }), ['agent', 'user', 'agent', null]);
  assert.deepStrictEqual(ownersOf({ title: 'Old', ownership: 'user', bubbles }), ['user', 'user', 'user', null]);
  assert.deepStrictEqual(ownersOf({ title: 'Old', bubbles: [bubbles[0], bubbles[2], bubbles[3]] }), ['agent', 'agent', null]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('fill is fog-only; rename is for planned bubbles', () => {
  const t = five();
  assert.throws(() => T.fill(t, '1', 'x'), /isn't fog/);
  T.rename(t, '1', 'Alpha');
  assert.strictEqual(t.bubbles[0].title, 'Alpha');
  T.fog(t, '2');
  assert.throws(() => T.rename(t, '2', 'x'), /plan it with fill/);
  assert.throws(() => T.fill(t, '2', ''), /needs a title/);
});

test('a title that is not 2–4 words warns, and the command still runs', () => {
  const empty = { title: 'T', bubbles: [] };
  const note = (n) => new RegExp(`\\(⚠ ${n} words? — a title is 2–4 words; details go in a hint\\)$`);
  const twoWords = T.add(empty, 'Parse input');
  const fourWords = T.add(twoWords.track, 'Parse the input file');
  const tooShort = T.add(fourWords.track, 'Parse');
  const tooLong = T.add(tooShort.track, 'Parse the whole input file');
  assert.strictEqual(twoWords.message, 'added bubble "Parse input"');
  assert.strictEqual(fourWords.message, 'added bubble "Parse the input file"');
  assert.match(tooShort.message, note(1));
  assert.match(tooLong.message, note(5));
  assert.strictEqual(tooLong.track.bubbles.length, 4);
  assert.match(T.rename(tooLong.track, '1', 'Parser'), note(1));
  assert.strictEqual(tooLong.track.bubbles[0].title, 'Parser');
  const { track: t, message } = T.add(tooLong.track, undefined, { fog: true, why: 'unsaid' });
  assert.strictEqual(message, 'added fog "???" — why: unsaid'); // fog has no title yet
  T.setBoundary(t, '5', 'src/a.ts');
  assert.match(T.fill(t, '5', 'Pick one of the two formats'), note(6));
  assert.strictEqual(t.bubbles[4].state, 'todo');
  assert.strictEqual(T.fill(T.fog(t, '5') && t, '5', 'Pick format'), 'filled "Pick format"');
});

test('bubble titles allow 30 characters and keep the full text when the CLI warns', () => {
  const limit = 'Validate configuration setting';
  const longer = limit + 's';
  const warning = /⚠ 31 characters — use 2–4 words and at most 30 characters/;
  const allowed = T.add({ bubbles: [] }, limit);
  const appended = T.add(allowed.track, longer);
  const inserted = T.add(appended.track, longer, { at: '1' });
  assert.strictEqual(allowed.message, `added bubble "${limit}"`);
  assert.match(appended.message, warning);
  assert.match(inserted.message, warning);
  let track = inserted.track;
  assert.match(T.rename(track, '2', longer), warning);
  track = T.add(track, undefined, { fog: true }).track;
  assert.match(T.fill(track, '4', longer), warning);
  track = T.add(track, undefined, { fog: true }).track;
  assert.match(T.setPrediction(track, '5', longer), warning);
  assert.match(T.fill(track, '5'), warning);
  assert.ok(track.bubbles.every(bubble => bubble.title === longer));
  assert.doesNotMatch(T.setTitle(track, longer), /⚠/);
});

test('a title over both limits gets one warning with both counts', () => {
  const note = T.titleNote('Check the input before processing');
  assert.match(note, /⚠ 5 words, 33 characters — use 2–4 words and at most 30 characters/);
  assert.strictEqual(note.match(/⚠/g).length, 1);
});

test('fog without a reason warns, and names the bubbles that still need one', () => {
  const t = { title: 'T', bubbles: ['A b', 'C d', 'E f'].map((title) => ({ title, state: 'todo' })) };
  assert.strictEqual(T.fog(t, '1'), `"A b" is now fog — no reason yet, say why it's unclear: why 1 <text>`);
  T.setWhy(t, '1', 'unsaid');
  assert.strictEqual(T.fog(t, '1'), '"A b" is now fog');
  assert.strictEqual(T.fog(t, '1:3'), 'bubbles 1–3 are now fog — no reason yet on 2, 3, say why each is unclear: why N <text>');
  T.setWhy(t, '2', 'unsaid');
  T.setWhy(t, '3', 'unsaid');
  assert.strictEqual(T.fog(t, '1:3'), 'bubbles 1–3 are now fog');
  assert.ok(t.bubbles.every((b) => b.state === 'fog'));
});

test('hint: adds up to three, overwrites or drops only with force', () => {
  const t = { title: 'T', bubbles: [{ title: 'A b', state: 'done' }] };
  const [bubble] = t.bubbles;
  assert.throws(() => T.hint(t, '1', ''), /hint needs text/);
  assert.strictEqual(T.hint(t, '1', '-'), 'no hints on "A b" to drop');
  assert.strictEqual(T.hint(t, '1', 'one'), 'hint 1 on "A b": one');
  assert.throws(() => T.hint(t, '1', '1 uno'), /^Error: that overwrites hint 1 on "A b": one — confirm with the human, then re-run with --force, or add a hint instead: hint N <text>$/);
  assert.strictEqual(T.hint(t, '1', '1 uno', { force: true }), 'hint 1 on "A b": "one" → "uno"'); // also with fewer than three
  assert.throws(() => T.hint(t, '1', '2 files at most', { force: true }), /no hint 2 on "A b" — .*a new hint can't start with a number/);
  assert.throws(() => T.hint(t, '1', '1', { force: true }), /hint 1 needs text/);
  T.hint(t, '1', 'two');
  assert.strictEqual(T.hint(t, '1', 'three'), 'hint 3 on "A b": three');
  assert.throws(() => T.hint(t, '1', 'four', { force: true }), /"A b" has 3 hints, 3 at most — .*\n    1  uno\n    2  two\n    3  three$/);
  assert.throws(() => T.hint(t, '1', '2 -'), /^Error: that drops hint 2 on "A b": two — confirm with the human, then re-run with --force$/);
  assert.strictEqual(T.hint(t, '1', '2 -', { force: true }), 'dropped hint 2 on "A b": two');
  assert.deepStrictEqual(bubble.hints, ['uno', 'three']);
  assert.throws(() => T.hint(t, '1', '-'), /that drops 2 hints on "A b" — confirm with the human, then re-run with --force\n    1  uno\n    2  three$/);
  assert.strictEqual(T.hint(t, '1', '-', { force: true }), 'dropped 2 hints on "A b"');
  assert.ok(!('hints' in bubble));
});

test('hint: leaves the boundary alone, and no longer asks for one', () => {
  const t = { title: 'T', bubbles: [{ title: 'C d', state: 'todo' }] };
  assert.strictEqual(T.hint(t, '1', 'only the parser'), 'hint 1 on "C d": only the parser');
  T.setBoundary(t, '1', 'src/a.ts');
  T.hint(t, '1', '-', { force: true });
  assert.strictEqual(t.bubbles[0].boundary, 'src/a.ts');
});

test('boundary: approve and fill warn when a planned bubble has none; fog and done need none', () => {
  const t = { title: 'T', draft: true, bubbles: [{ title: 'A b', state: 'done' }, { title: 'C d', state: 'todo' }, { title: '???', state: 'fog' }, { title: 'E f', state: 'todo' }] };
  assert.match(T.approve(t), /before the first bubble\n⚠ no boundary on bubbles 2, 4 — name the places each may touch: boundary N <places>$/);
  assert.strictEqual(T.fill(t, '3', 'Own words'), 'filled "Own words"\n⚠ no boundary on bubble 3 — name the places it may touch: boundary 3 <places>');
  for (const n of ['2', '3', '4']) T.setBoundary(t, n, 'src/a.ts');
  T.fog(t, '3');
  assert.strictEqual(T.fill(t, '3', 'Own words'), 'filled "Own words"');
  t.draft = true;
  assert.match(T.approve(t), /before the first bubble$/);
});

test('boundary: more than five places warn, and it is still saved', () => {
  const t = { title: 'T', bubbles: [{ title: 'A b', state: 'todo' }] };
  assert.strictEqual(T.setBoundary(t, '1', 'a, b, c, d, e (x, y)'), 'boundary on "A b": a, b, c, d, e (x, y)'); // brackets describe a place
  assert.strictEqual(T.setBoundary(t, '1', 'a, b, c, d, e, f', { force: true }), 'boundary on "A b": a, b, c, d, e, f (⚠ 6 places, about 5 at most — a wide boundary often means two bubbles)');
  assert.strictEqual(t.bubbles[0].boundary, 'a, b, c, d, e, f');
});

test('boundary: set and clear, apart from the hints', () => {
  const t = { title: 'T', bubbles: [{ title: 'A b', state: 'todo', hints: ['a note'] }] };
  const [bubble] = t.bubbles;
  assert.strictEqual(T.setBoundary(t, '1', '-'), 'no boundary on "A b" to clear');
  assert.strictEqual(T.setBoundary(t, '1', 'src/a.ts, test/'), 'boundary on "A b": src/a.ts, test/');
  const refusal = (verb) => new RegExp(`^Error: that ${verb} the boundary on "A b": src/a\\.ts, test/ — confirm with the human, then re-run with --force$`);
  assert.throws(() => T.setBoundary(t, '1', 'src/b.ts'), refusal('replaces'));
  assert.throws(() => T.setBoundary(t, '1', '-'), refusal('clears'));
  T.setBoundary(t, '1', 'src/a.ts, test/'); // the same places: nothing is lost
  T.setBoundary(t, '1', 'src/b.ts', { force: true });
  assert.deepStrictEqual([bubble.hints, bubble.boundary], [['a note'], 'src/b.ts']);
  assert.strictEqual(T.setBoundary(t, '1', '-', { force: true }), 'cleared boundary on "A b"');
  assert.deepStrictEqual(bubble, { title: 'A b', state: 'todo', hints: ['a note'] });
});

test('boundary: the list prints it after the title, except the active one, and never twice', () => {
  const t = { title: 'T', bubbles: [
    { title: 'A b', state: 'todo', hints: ['first', 'second'], boundary: 'src/a.ts' },
    { title: 'C d', state: 'todo', hints: ['old'], boundary: 'src/c.ts', fork: 'c.json' },
    { title: 'E f', state: 'todo', boundary: 'src/e.ts' },
  ] };
  const list = (track) => T.renderBubbleList(track, { ascii: false });
  assert.strictEqual(list(t), '→ 1   ◐ todo   A b\n        ↳ 1 first\n        ↳ 2 second\n  2   ○ todo   C d ⑂ c.json [src/c.ts]\n        ↳ 1 old\n  3   ○ todo   E f [src/e.ts]');
  assert.match(list({ ...t, draft: true }), /A b \[src\/a\.ts\]\n/); // nothing is active on a draft
});

test('list: a bubble whose notes are left out keeps its head line', () => {
  const t = { title: 'T', bubbles: [{ title: 'A b', state: 'todo', hints: ['one'] }, { title: 'C d', state: 'fog', why: 'open' }] };
  const onlyFirst = (bubble) => bubble === t.bubbles[0];
  assert.strictEqual(T.renderBubbleList(t, { ascii: false }, onlyFirst), '→ 1   ◐ todo   A b\n        ↳ 1 one\n  2   ❓ fog    C d');
  assert.deepStrictEqual([T.hasNotes(t.bubbles[0]), T.hasNotes(t.bubbles[1]), T.hasNotes({ title: 'E', state: 'todo' })], [true, true, false]);
});

test('boundary: follows "bubble N" mentions, and moves to another track', () => {
  const original = { title: 'T', bubbles: [{ title: 'A', state: 'todo', boundary: 'the files of bubble 2' }, { title: 'B', state: 'todo' }] };
  const { track: t } = T.add(original, 'New one', { at: 1 });
  assert.strictEqual(t.bubbles[1].boundary, 'the files of bubble 3');
  const { target } = T.moveTo(t, '2:3', { title: 'O', bubbles: [] }, 'other');
  assert.strictEqual(target.bubbles[0].boundary, 'the files of bubble 2');
});

test('hint: set, list shows it, clear', () => {
  const t = five();
  T.hint(t, '2', 'keep it soft');
  assert.match(T.renderBubbleList(t, { ascii: true }), /B\n\s+↳ 1 keep it soft/);
  T.hint(t, '2', '-', { force: true });
  assert.strictEqual(t.bubbles[1].hints, undefined);
});

test('render: prev ‹ active › next with labels shortened at word boundaries', () => {
  const t = {
    title: 'P',
    bubbles: [
      { title: 'Remove nesting from the CLI and the library', state: 'done' },
      { title: 'Where am I', state: 'todo' },
      { title: 'Supercalifragilisticexpialidocious', state: 'todo' },
    ],
  };
  assert.strictEqual(T.render(t, { ascii: false }), 'P   S ●──◐──○ F   Remove nesting from… ‹ ◐ Where am I › Supercalifragilisti…');
  assert.strictEqual(T.shorten('Where am I', T.SYMBOLS.ascii), 'Where am I');
  assert.strictEqual(T.shorten('Remove nesting from the CLI', T.SYMBOLS.ascii), 'Remove nesting...');
  t.bubbles[1].state = 'done';
  assert.strictEqual(T.render(t, { ascii: false }), 'P   S ●──●──◐ F   Where am I ‹ ◐ Supercalifragilisti…');
});

test('handoff: save with timestamp, clear, needs a note', () => {
  const t = five();
  T.setHandoff(t, 'parser done, tests missing', new Date('2026-10-15T20:41:00Z'));
  assert.deepStrictEqual(t.handoff, { note: 'parser done, tests missing', at: '2026-10-15 20:41 UTC' });
  T.setHandoff(t, '-');
  assert.strictEqual(t.handoff, undefined);
  assert.throws(() => T.setHandoff(t, ''), /needs a note/);
});

test('near misses: prefix or edit distance under a length-based cutoff, closest first', () => {
  assert.strictEqual(T.editDistance('flow-anlysis', 'flow-analysis'), 1);
  assert.strictEqual(T.editDistance('', 'abc'), 3);
  assert.deepStrictEqual([3, 4, 5, 12].map((n) => T.nearCutoff('x'.repeat(n))), [0, 1, 2, 2]);
  assert.ok(T.isNearMiss('flow', 'flow-analysis')); // prefix
  assert.ok(T.isNearMiss('tesr', 'test')); // 4 characters: 1 edit
  assert.ok(!T.isNearMiss('tset', 'test')); // a swap is 2 edits
  assert.ok(T.isNearMiss('auth-ssso', 'auth-sso'));
  assert.ok(!T.isNearMiss('ui', 'ux'));
  assert.ok(!T.isNearMiss('same', 'SAME')); // the same name isn't a miss
  assert.deepStrictEqual(T.nearMisses('flow', ['flow-analysis', 'flow-chart', 'other']), ['flow-chart', 'flow-analysis']);
});

test('sameName: the stored name a name matches ignoring case, the exact one first', () => {
  assert.strictEqual(T.sameName('Flow-Analysis', ['dev', 'flow-analysis']), 'flow-analysis');
  assert.strictEqual(T.sameName('Dev', ['DEV', 'Dev']), 'Dev'); // exact wins
  assert.strictEqual(T.sameName('flow', ['flow-analysis']), undefined);
});
