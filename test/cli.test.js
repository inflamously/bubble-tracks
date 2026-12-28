import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(__dirname, '..', 'skills', 'bubble', 'scripts', 'cli', 'bubble.js');

function repo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-cli-'));
  const run = (...args) =>
    spawnSync(process.execPath, [CLI, '--dir', dir, ...args], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '', CODEX_THREAD_ID: '', BUBBLES_ASCII: '' } });
  const track = () => JSON.parse(fs.readFileSync(path.join(dir, '.bubble-tracks', 'track.json'), 'utf8'));
  run('init', 'P');
  for (const t of ['A', 'B', 'C']) run('add', t);
  return { run, track, dir };
}
const titles = (t) => t.bubbles.map((b) => b.title).join('');

function gitUuids(track) {
  return track.bubbles.map(bubble => track.extensions.git.bubbles[bubble.id].uuid);
}

test('git enable reads a worktree file and preserves ids, links and UUIDs', () => {
  const { dir, run, track } = repo();
  const marker = path.join(dir, '.git');
  const original = track();
  fs.mkdirSync(path.join(dir, 'git admin'));
  for (const invalid of ['gitdir: missing', 'gitdir: ', 'other: git admin', 'gitdir: git admin\nextra']) {
    fs.writeFileSync(marker, invalid + '\n');
    assert.doesNotMatch(run('switch').stdout, /git enable/);
    assert.strictEqual(run('git', 'enable').status, 1);
    assert.deepStrictEqual(track(), original);
  }

  fs.writeFileSync(marker, 'gitdir: git admin\r\n');
  assert.match(run('fork', '2', 'child').stdout, /bubble git enable/);
  assert.match(run('switch', 'track').stdout, /bubble git enable/);
  const before = track();
  assert.strictEqual(run('git', 'enable').status, 0);
  const enabled = track();
  const { extensions, ...rest } = enabled;
  assert.deepStrictEqual(rest, before);
  assert.ok(gitUuids(enabled).every(Boolean));
  const file = path.join(dir, '.bubble-tracks', 'track.json');
  const timestamp = new Date('2020-01-01T00:00:00Z');
  fs.utimesSync(file, timestamp, timestamp);
  assert.strictEqual(run('git enable').status, 0);
  assert.strictEqual(fs.statSync(file).mtimeMs, timestamp.getTime());
  assert.deepStrictEqual(track(), enabled);
  assert.strictEqual(run('rename', '2', 'New title').status, 0);
  assert.strictEqual(run('move', '2', 'to', '1').status, 0);
  assert.strictEqual(gitUuids(track())[0], gitUuids(enabled)[1]);
  const child = JSON.parse(fs.readFileSync(path.join(dir, '.bubble-tracks', 'child.json'), 'utf8'));
  assert.strictEqual(child.parent.bubble, enabled.bubbles[1].id);
  assert.strictEqual(child.title, 'New title');
  assert.strictEqual(child.extensions, undefined);
});

test('UUIDs follow moves between enabled tracks and stay off ordinary tracks', () => {
  const { dir, run, track } = repo();
  fs.mkdirSync(path.join(dir, '.git'));
  const command = (...args) => {
    const result = run(...args);
    assert.strictEqual(result.status, 0, result.stderr);
  };
  const read = name => JSON.parse(fs.readFileSync(path.join(dir, '.bubble-tracks', name + '.json'), 'utf8'));
  command('git', 'enable');
  command('create', 'other');
  command('git', 'enable');
  command('add', 'New item');
  command('insert', 'at', '1', '?', 'Needs input');
  const incoming = gitUuids(read('other'));
  assert.ok(incoming.every(Boolean));
  command('fill', 'First item');
  command('move', '1:2', '--to', 'track');
  assert.deepStrictEqual(gitUuids(track()).slice(3), incoming);
  assert.deepStrictEqual(read('other').extensions.git.bubbles, {});
  assert.deepStrictEqual(track().bubbles.slice(3).map(b => b.id), [4, 5]);
  command('create', 'plain');
  command('add', 'Ordinary item');
  assert.ok(!('uuid' in read('plain').bubbles[0]));
  command('move', '1', '--to', 'track');
  command('insert', 'at', '1', 'Extra item', '--to', 'track');
  const ids = gitUuids(track());
  assert.ok(ids.every(Boolean));
  assert.strictEqual(new Set(ids).size, 7);
  command('switch', 'track');
  command('move', '1:2', '--to', 'plain', '--force');
  assert.deepStrictEqual(read('plain').bubbles.map(item => item.title), ['Extra item', 'A']);
  assert.strictEqual(read('plain').extensions, undefined);
  assert.ok(read('plain').bubbles.every(b => !('uuid' in b)));
});

test('a move that would lose UUIDs pauses before either file or the journal changes', () => {
  const { dir, run } = repo();
  fs.mkdirSync(path.join(dir, '.git'));
  run('git', 'enable');
  run('create', 'plain');
  run('switch', 'track');
  const folder = path.join(dir, '.bubble-tracks');
  const files = () => ['track.json', 'plain.json', 'current'].map(name => fs.readFileSync(path.join(folder, name), 'utf8'));
  const before = files();

  const paused = run('mv', '1:2', '--to', 'plain');

  assert.strictEqual(paused.status, 1);
  assert.strictEqual(paused.stdout, '');
  assert.match(paused.stderr, /\[git\] Move paused.*bubble git enable.*--force/);
  assert.deepStrictEqual(files(), before);
  assert.ok(!fs.existsSync(path.join(folder, '.private', 'transfer.json')));
});

test('retrying after git enable preserves UUIDs and uses the latest destination IDs', () => {
  const { dir, run, track } = repo();
  fs.mkdirSync(path.join(dir, '.git'));
  run('git', 'enable');
  const original = gitUuids(track());
  run('create', 'plain');
  run('switch', 'track');
  assert.strictEqual(run('move', '1:2', '--to', 'plain').status, 1);

  run('switch', 'plain');
  run('add', 'Intervening item');
  assert.strictEqual(run('git', 'enable').status, 0);
  run('switch', 'track');
  const retry = run('move', '1:2', '--to', 'plain');

  assert.strictEqual(retry.status, 0, retry.stderr);
  const destination = JSON.parse(fs.readFileSync(path.join(dir, '.bubble-tracks', 'plain.json'), 'utf8'));
  assert.deepStrictEqual(destination.bubbles.map(item => item.title), ['Intervening item', 'A', 'B']);
  assert.deepStrictEqual(gitUuids(destination).slice(1), original.slice(0, 2));
  assert.deepStrictEqual(gitUuids(track()), original.slice(2));
});

test('grammar: optional "bubble" word, one quoted phrase, insert at N ?', () => {
  const { run, track } = repo();
  assert.strictEqual(run('bubble', 'move', '1', 'to', '3').status, 0);
  assert.strictEqual(titles(track()), 'BCA');
  assert.strictEqual(run('move 2:3 to 1').status, 0);
  assert.strictEqual(titles(track()), 'CAB');
  run('insert', 'at', '2', '?');
  assert.deepStrictEqual(track().bubbles[1], { title: '???', state: 'fog', owner: null, id: 4 }); // A B C are 1 2 3
  run('add', '?');
  assert.strictEqual(track().bubbles[4].state, 'fog');
  run('insert', '1', 'Zero', 'first');
  assert.strictEqual(track().bubbles[0].title, 'Zero first');
  assert.strictEqual(run('title', 'Short', 'name').status, 0);
  assert.strictEqual(track().title, 'Short name');
  assert.match(run('title').stderr, /needs text/);
});

test('done prints the next line, not a stop; show still exits 3 on fog', () => {
  const { run } = repo();
  const r = run('done');
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /▶ go on — their yes covers the next step too/);
  assert.doesNotMatch(r.stdout, /⏸ stop/);
  run('fog', '2');
  assert.strictEqual(run('show').status, 3);
});

test('errors: usage, unknown options, --force for done bubbles', () => {
  const { run, track } = repo();
  assert.match(run('move', '1').stderr, /usage: move/);
  assert.match(run('hint', 'x').stderr, /usage: hint/);
  assert.match(run('add', 'x', '--into', '2').stderr, /unknown option/);
  run('done');
  assert.match(run('fog', '1').stderr, /--force/);
  assert.strictEqual(run('fog', '1', '--force').status, 0);
  assert.strictEqual(track().bubbles[0].state, 'fog');
});

test('multiple tracks: switch creates then resumes, refuses a near miss, tracks lists, delete guards', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-multi-'));
  const run = (...args) =>
    spawnSync(process.execPath, [CLI, '--dir', dir, ...args], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '', CODEX_THREAD_ID: '', BUBBLES_ASCII: '' } });
  const read = (name) => JSON.parse(fs.readFileSync(path.join(dir, '.bubble-tracks', `${name}.json`), 'utf8'));
  const current = () => fs.readFileSync(path.join(dir, '.bubble-tracks', 'current'), 'utf8').trim();

  assert.match(run('show').stderr, /switch <name>/);
  assert.match(run('switch').stderr, /no tracks yet/);
  assert.match(run('switch', 'idea-a', 'Idea', 'A').stdout, /created track "idea-a"/);
  run('add', 'first');
  const slip = run('switch', 'idea-b'); // one letter off idea-a: a near miss, so create makes it
  assert.strictEqual(slip.status, 1);
  assert.match(slip.stderr, /no track "idea-b" — did you mean "idea-a"\? To resume: switch idea-a\. For a new track: create idea-b/);
  assert.ok(!fs.existsSync(path.join(dir, '.bubble-tracks', 'idea-b.json')));
  assert.strictEqual(current(), 'idea-a');
  assert.match(run('create', 'idea-b').stdout, /created track "idea-b"/);
  run('add', 'other');
  assert.strictEqual(current(), 'idea-b');
  assert.deepStrictEqual(read('idea-a'), { title: 'Idea A', bubbles: [{ title: 'first', state: 'todo', owner: 'agent', id: 1 }], nextId: 2 });

  assert.match(run('switch').stdout, /resumed track "idea-b"/); // bare switch: the current track
  fs.writeFileSync(path.join(dir, '.bubble-tracks', 'current'), 'gone\n');
  assert.match(run('switch', '--dir', dir).stderr, /no tracks yet/); // no current, no default
  run('switch', 'idea-b');

  const resumed = run('switch idea-a');
  assert.match(resumed.stdout, /resumed track "idea-a"/);
  assert.match(resumed.stdout, /◐ first/);
  assert.strictEqual(current(), 'idea-a');
  assert.match(run('tracks').stdout, /→ idea-a .*Idea A[\s\S]*  idea-b /);

  assert.match(run('create', 'idea-a').stderr, /already exists/);
  assert.match(run('switch', '../evil').stderr, /bad track name/);
  assert.match(run('delete', 'idea-a', '--force').stderr, /current track/);
  assert.match(run('delete', 'idea-b').stderr, /--force/);
  assert.strictEqual(run('delete', 'idea-b', '--force').status, 0);
  assert.ok(!fs.existsSync(path.join(dir, '.bubble-tracks', 'idea-b.json')));

  fs.writeFileSync(path.join(dir, '.bubble-tracks', 'current'), 'gone\n');
  assert.match(run('show').stderr, /current track "gone" not found .*idea-a/);
});

test('switch: a near-miss name is refused, closed tracks and short names aside', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-near-'));
  const run = (...args) => spawnSync(process.execPath, [CLI, '--dir', dir, ...args], { encoding: 'utf8' });
  const exists = (name) => fs.existsSync(path.join(dir, '.bubble-tracks', `${name}.json`));
  for (const name of ['flow-analysis', 'flow-chart', 'ui', 'old-plan']) run('create', name);
  run('close', 'old-plan', '--force');

  assert.match(run('switch', 'flow').stderr, /did you mean "flow-chart", "flow-analysis"\? To resume: switch flow-chart/); // prefix, closest first
  assert.match(run('switch', 'Flow-Anlysis').stderr, /did you mean "flow-analysis"/); // a typo, any case
  assert.ok(!exists('flow') && !exists('Flow-Anlysis'));
  assert.match(run('switch', 'ux').stdout, /created track "ux"/); // 3 characters or less: only a prefix counts
  assert.match(run('switch', 'old-plans').stdout, /created track "old-plans"/); // closed tracks don't count
  assert.match(run('switch', 'flow-analysis-v2').stdout, /created track "flow-analysis-v2"/); // longer, too far off
  assert.match(run('create', 'flow').stdout, /created track "flow"/); // create skips the check
  // a case-only difference is the same track on every file system: resumed as stored, never created next to it
  const r = run('switch', 'Flow-Analysis');
  assert.match(r.stdout, /resumed track "flow-analysis" \(names ignore case: "Flow-Analysis" is "flow-analysis"\)/);
  assert.strictEqual(fs.readFileSync(path.join(dir, '.bubble-tracks', 'current'), 'utf8').trim(), 'flow-analysis');
  assert.match(run('create', 'FLOW').stderr, /track "flow" already exists — use: switch flow/);
  assert.deepStrictEqual(fs.readdirSync(path.join(dir, '.bubble-tracks')).filter((f) => /^flow/i.test(f)).sort(), ['flow-analysis-v2.json', 'flow-analysis.json', 'flow-chart.json', 'flow.json']);
});

test('close: needs --force, marks the track closed, stays current, only once', () => {
  const { run, track } = repo();
  run('done');
  assert.match(run('close', 'nope', '--force').stderr, /no track "nope"/);
  assert.match(run('close', 'track').stderr, /permanent .*--force/);
  assert.strictEqual(track().closed, undefined);
  const r = run('close', 'track', '--force');
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /closed track "track" — read-only/);
  const t = track();
  assert.ok(!Number.isNaN(Date.parse(t.closed.at)));
  assert.deepStrictEqual(t.bubbles.map((b) => b.state), ['done', 'todo', 'todo']); // open bubbles keep their state
  assert.match(run('tracks').stdout, /→ track .*S ●──○──○ F   🔒 closed/); // still current, nothing active
  assert.match(run('close', 'track', '--force').stderr, /already closed/);
});

test('tracks hides closed tracks unless current; --closed lists only them, --all everything', () => {
  const { run } = repo();
  for (const t of ['old', 'open', 'done']) run('switch', t);
  run('add', 'D');
  run('done'); // its last done closes "done"
  run('close', 'old', '--force');
  run('close', 'track', '--force');
  run('switch', 'track'); // current and closed: it still shows
  const names = (out) => out.split('\n').filter((l) => /^[→ ] [a-z]/.test(l)).map((l) => l.slice(2).split(' ')[0]);
  let out = run('tracks').stdout;
  assert.deepStrictEqual(names(out), ['open', 'track']);
  assert.match(out, /  2 closed hidden — tracks --all/);
  out = run('tracks', '--closed').stdout;
  assert.deepStrictEqual(names(out), ['done', 'old', 'track']);
  assert.doesNotMatch(out, /hidden/);
  out = run('tracks', '--all').stdout;
  assert.deepStrictEqual(names(out), ['done', 'old', 'open', 'track']);
  assert.doesNotMatch(out, /hidden/);
  assert.match(run('tracks', '--closed', '--all').stderr, /--closed or --all, not both/);
  run('switch', 'open');
  assert.deepStrictEqual(names(run('tracks').stdout), ['open']); // no longer current: hidden too
  assert.match(run('tracks').stdout, /3 closed hidden/);
});

test('tracks --closed with nothing closed says so', () => {
  const { run } = repo();
  assert.match(run('tracks', '--closed').stdout, /^no closed tracks$/m);
});

test('closed track is read-only: every change is refused, nothing is written', () => {
  const { run, track } = repo();
  run('hint', '2', 'note');
  run('fog', '3');
  run('close', 'track', '--force');
  const before = JSON.stringify(track());
  const changes = [
    ['add', 'D'], ['add', '?'], ['insert', 'at', '1', 'Z'], ['remove', '1'], ['move', '1', 'to', '3'],
    ['rename', '1', 'X'], ['title', 'New'], ['hint', '1', 'h'], ['hint', '2', '-', '--force'], ['fog', '2'],
    ['type', '3', 'kk'], ['fill', '3', 'F'], ['done'], ['handoff', 'note'],
  ];
  for (const args of changes) {
    const r = run(...args);
    assert.strictEqual(r.status, 1, args.join(' '));
    assert.match(r.stderr, /track "track" is closed \(read-only\) — fork, diverge or switch/, args.join(' '));
  }
  assert.strictEqual(JSON.stringify(track()), before);
  assert.strictEqual(run('show').status, 0);
  assert.match(run('move', '1').stderr, /usage: move/); // bad input still gets its usage line
});

test('show on a closed track: every title and hint, nothing active, fog never exits 3', () => {
  const { run } = repo();
  run('hint', '2', 'the detail');
  run('fog', '1');
  assert.strictEqual(run('show').status, 3);
  run('close', 'track', '--force');
  const r = run('show');
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /  1   ❓ fog    A\n  2   ○ todo   B\n        ↳ 1 the detail\n  3   ○ todo   C/);
  assert.doesNotMatch(r.stdout, /→|needs the human|is fog/);
  assert.match(r.stdout, /🔒 closed \d{4}-\d\d-\d\dT.* — read-only/);
});

test('fork and diverge from a closed track: the child links back, the closed track is never written', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-closed-'));
  const run = (...args) =>
    spawnSync(process.execPath, [CLI, '--dir', dir, ...args], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '', CODEX_THREAD_ID: '', BUBBLES_ASCII: '' } });
  const raw = (name) => fs.readFileSync(path.join(dir, '.bubble-tracks', `${name}.json`), 'utf8');
  const current = () => fs.readFileSync(path.join(dir, '.bubble-tracks', 'current'), 'utf8').trim();
  run('switch', 'old');
  for (const t of ['A', 'B', 'C']) run('add', t);
  run('done');
  run('close', 'old', '--force');
  const before = raw('old');

  const side = run('diverge', '2', 'side');
  assert.strictEqual(side.status, 0);
  assert.match(side.stdout, /diverged from "B" of closed track "old" into track "side"/);
  assert.deepStrictEqual(JSON.parse(raw('side')).origin, { track: 'old.json', bubble: 2, title: 'B' });
  assert.strictEqual(current(), 'side');

  run('switch', 'old');
  assert.match(run('fork', '3', 'deeper').stdout, /forked "C" of closed track "old"/);
  assert.strictEqual(JSON.parse(raw('deeper')).parent.title, 'C');
  assert.strictEqual(current(), 'deeper');
  assert.strictEqual(raw('old'), before);
});

test('links skip closed tracks: no title sync either way, no pop into a closed parent', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-links-'));
  const run = (...args) =>
    spawnSync(process.execPath, [CLI, '--dir', dir, ...args], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '', CODEX_THREAD_ID: '', BUBBLES_ASCII: '' } });
  const raw = (name) => fs.readFileSync(path.join(dir, '.bubble-tracks', `${name}.json`), 'utf8');

  // closed parent: a child forked off it runs on, nothing flows back
  run('switch', 'top');
  run('add', 'A');
  run('add', 'B');
  run('close', 'top', '--force');
  run('fork', '1', 'kid');
  run('add', 'only');
  const top = raw('top');
  assert.strictEqual(run('title', 'Renamed').status, 0);
  assert.strictEqual(JSON.parse(raw('kid')).parent.title, 'A'); // still names the bubble it came from
  const done = run('done');
  assert.strictEqual(done.status, 0);
  assert.doesNotMatch(done.stdout, /popped "A"/);
  assert.strictEqual(raw('top'), top);

  // closed child: renaming the open parent's bubble leaves it alone
  run('switch', 'p2');
  run('add', 'X');
  run('add', 'W'); // keeps p2 open once X pops
  run('fork', '1', 'k2');
  run('add', 'y');
  run('close', 'k2', '--force');
  const k2 = raw('k2');
  run('switch', 'p2');
  const r = run('rename', '1', 'Z');
  assert.strictEqual(r.status, 0);
  assert.doesNotMatch(r.stdout, /renamed too/);
  assert.strictEqual(raw('k2'), k2);
});

test('closing a fork counts as finished: the parent bubble pops, on up the chain; done stops waiting', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-closepop-'));
  const run = (...args) =>
    spawnSync(process.execPath, [CLI, '--dir', dir, ...args], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '', CODEX_THREAD_ID: '', BUBBLES_ASCII: '' } });
  const load = (name) => JSON.parse(fs.readFileSync(path.join(dir, '.bubble-tracks', `${name}.json`), 'utf8'));

  // a closed fork pops its parent bubble, and the now finished parent pops its own parent
  run('switch', 'top');
  run('add', 'A');
  run('add', 'B');
  run('fork', '1', 'mid');
  run('add', 'm');
  run('fork', '1', 'leaf');
  run('add', 'unfinished');
  const r = run('close', 'leaf', '--force');
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /fork finished — popped "m" in mid\.json/);
  assert.match(r.stdout, /fork finished — popped "A" in top\.json/);
  assert.strictEqual(load('leaf').bubbles[0].state, 'todo'); // open bubbles keep their state
  assert.deepStrictEqual(load('top').bubbles.map((b) => b.state), ['done', 'todo']);

  // done on the parent no longer waits for a closed fork
  run('switch', 'p3');
  run('add', 'Y');
  run('fork', '1', 'k3');
  run('switch', 'p3');
  assert.match(run('done').stderr, /waits for its fork k3\.json/); // empty, open fork: still waits
  fs.writeFileSync(path.join(dir, '.bubble-tracks', 'k3.json'), JSON.stringify({ ...load('k3'), closed: { at: '2026-10-17T00:00:00.000Z' } }));
  assert.match(run('done').stdout, /popped "Y"/);
});

test('the last done closes the track, its open forks, and a parent whose last bubble it pops; an empty track stays open', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-autoclose-'));
  const run = (...args) =>
    spawnSync(process.execPath, [CLI, '--dir', dir, ...args], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '', CODEX_THREAD_ID: '', BUBBLES_ASCII: '' } });
  const load = (name) => JSON.parse(fs.readFileSync(path.join(dir, '.bubble-tracks', `${name}.json`), 'utf8'));
  const save = (name, t) => fs.writeFileSync(path.join(dir, '.bubble-tracks', `${name}.json`), JSON.stringify(t));

  // top: A -> mid (one bubble), B; mid's last done closes mid and pops A, top keeps B open
  run('switch', 'top');
  run('add', 'A');
  run('add', 'B');
  run('fork', '1', 'mid');
  assert.match(run('done').stderr, /the track is empty/); // empty: nothing to finish
  assert.strictEqual(load('mid').closed, undefined);
  run('add', 'm');
  let r = run('done');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /popped "m"\nall done — closed track "mid": read-only from now on; a follow-up is a diverge or a new track\nfork finished — popped "A" in top\.json\n/);
  assert.match(r.stdout, /🔒 closed/);
  assert.doesNotMatch(r.stdout, /▶ go on/);
  assert.ok(load('mid').closed);
  assert.strictEqual(load('top').closed, undefined); // B is still open

  // an all-done fork left open (closed before auto-close existed) closes with its parent
  run('switch', 'top');
  run('fork', '2', 'kid');
  run('add', 'k');
  save('kid', { ...load('kid'), bubbles: load('kid').bubbles.map((b) => ({ ...b, state: 'done' })) });
  run('switch', 'top');
  r = run('done');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /all done — closed track "top"/);
  assert.match(r.stdout, /closed fork "kid"/);
  assert.doesNotMatch(r.stdout, /"mid"/); // already closed: not listed again
  assert.ok(load('top').closed && load('kid').closed);
  assert.match(run('add', 'Late').stderr, /track "top" is closed/);

  // a fork's last done closes the parent too when it pops the parent's last bubble
  run('switch', 'solo');
  run('add', 'S');
  run('fork', '1', 'solo-kid');
  run('add', 's');
  r = run('done');
  assert.match(r.stdout, /closed track "solo-kid"[^]*popped "S" in solo\.json\nall done — closed track "solo"/);
  assert.ok(load('solo').closed);
});

test('close cascades top down to every fork, whatever its state; side tracks stay open; only the top pops', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-cascade-'));
  const run = (...args) =>
    spawnSync(process.execPath, [CLI, '--dir', dir, ...args], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '', CODEX_THREAD_ID: '', BUBBLES_ASCII: '' } });
  const load = (name) => JSON.parse(fs.readFileSync(path.join(dir, '.bubble-tracks', `${name}.json`), 'utf8'));

  // root #1 -> top; top #1 -> mid -> leaf, top #2 -> done-kid (finished), top #3 -> gone (deleted), top #3 -> side (diverged)
  run('switch', 'root');
  run('add', 'R');
  run('fork', '1', 'top');
  for (const t of ['A', 'B', 'C']) run('add', t);
  run('fork', '2', 'done-kid');
  run('add', 'd');
  run('done');
  run('switch', 'top');
  run('fork', '3', 'gone');
  run('switch', 'top');
  run('diverge', '3', 'side');
  run('add', 's');
  run('switch', 'top');
  run('fork', '1', 'mid');
  run('add', 'm');
  run('fork', '1', 'leaf');
  run('add', '?');
  run('switch', 'root');
  run('delete', 'gone', '--force');

  const ask = run('close', 'top');
  assert.match(ask.stderr, /closing "top" \(and its forks "mid", "leaf"\) is permanent .*--force/); // done-kid closed on its last done
  assert.strictEqual(load('top').closed, undefined);

  const r = run('close', 'top', '--force');
  assert.strictEqual(r.status, 0, r.stderr);
  const lines = r.stdout.split('\n');
  const at = (re) => lines.findIndex((l) => re.test(l));
  assert.ok(at(/^closed track "top"/) < at(/closed fork "mid"/) && at(/closed fork "mid"/) < at(/closed fork "leaf"/)); // top down
  assert.match(r.stdout, /fork finished — popped "R" in root\.json/); // the top pops its own parent
  assert.match(r.stdout, /fork "done-kid": already closed/);
  assert.match(r.stdout, /fork "gone": missing, skipped/);
  for (const t of ['top', 'mid', 'leaf', 'done-kid']) assert.ok(load(t).closed, t);
  assert.strictEqual(load('side').closed, undefined); // diverged: independent by design
  assert.deepStrictEqual(load('top').bubbles.map((b) => b.state), ['todo', 'done', 'todo']); // forks never pop the closing parent
  assert.strictEqual(load('leaf').bubbles[0].state, 'fog'); // any state

  // re-running close on a closed track picks up forks still open (e.g. after a failure), notes the rest
  const mid = load('mid');
  delete mid.closed;
  fs.writeFileSync(path.join(dir, '.bubble-tracks', 'mid.json'), JSON.stringify(mid));
  const again = run('close', 'top', '--force');
  assert.strictEqual(again.status, 0, again.stderr);
  assert.match(again.stdout, /track "top" is already closed — closing its open forks/);
  assert.match(again.stdout, /closed fork "mid"/);
  assert.match(again.stdout, /fork "leaf": already closed/);
  assert.match(run('close', 'top', '--force').stderr, /track "top" is already closed/);
});

/** A repo with track "main" (A B C, current) and track "other" (X). */
function twoTracks() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-to-'));
  const run = (...args) =>
    spawnSync(process.execPath, [CLI, '--dir', dir, ...args], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '', CODEX_THREAD_ID: '', BUBBLES_ASCII: '' } });
  const file = (name) => path.join(dir, '.bubble-tracks', name);
  const read = (name) => JSON.parse(fs.readFileSync(file(`${name}.json`), 'utf8'));
  const current = () => fs.readFileSync(file('current'), 'utf8').trim();
  run('create', 'other', 'O');
  run('add', 'X');
  run('create', 'main', 'M');
  for (const t of ['A', 'B', 'C']) run('add', t);
  return { run, read, current };
}

test('--to: add, insert and hint write into that track; the current track stays as it is', () => {
  const { run, read, current } = twoTracks();
  const main = JSON.stringify(read('main'));
  const r = run('add', 'Later', '--to', 'other');
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /added bubble "Later" \(⚠ 1 word[^)]*\) — on track "other"; the current track stays "main"/);
  assert.match(r.stdout, /^O   S ◐──○ F/m); // shows the track it wrote into
  run('add', '?', '--to', 'other');
  run('insert', 'at', '1', 'First', '--to', 'other');
  run('hint', '2', 'x note', '--to', 'other');
  assert.deepStrictEqual(read('other').bubbles, [
    { title: 'First', state: 'todo', owner: 'agent', id: 4 },
    { title: 'X', state: 'todo', owner: 'agent', id: 1, hints: ['x note'] },
    { title: 'Later', state: 'todo', owner: 'agent', id: 2 },
    { title: '???', state: 'fog', owner: null, id: 3 },
  ]);
  assert.strictEqual(JSON.stringify(read('main')), main);
  assert.strictEqual(current(), 'main');
});

test('options: --to=<track> works, text starting with - goes after --, a missing value is named', () => {
  const { run, read } = twoTracks();
  assert.strictEqual(run('add', 'Eq', '--to=other').status, 0);
  assert.strictEqual(read('other').bubbles.at(-1).title, 'Eq');
  const r = run('hint', '2', 'use', '-v', 'flag');
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /unknown option "-v" — try: help \(text starting with - goes after --\)/);
  assert.strictEqual(read('main').bubbles[1].hints, undefined);
  assert.strictEqual(run('hint', '2', '--', 'use', '-v', 'flag').status, 0);
  assert.deepStrictEqual(read('main').bubbles[1].hints, ['use -v flag']);
  assert.strictEqual(run('hint', '2', '-', '--force').status, 0); // a lone - still drops
  assert.strictEqual(read('main').bubbles[1].hints, undefined);
  assert.match(run('show', '--at').stderr, /--at needs a value/);
});

test('options: a repeated option or one inside the text is refused, nothing is written', () => {
  const { run, read } = twoTracks();
  const saved = JSON.stringify([read('main'), read('other')]);
  const twice = run('add', 'Move', '--to', 'spacing', '--to', 'other');
  assert.strictEqual(twice.status, 1);
  assert.match(twice.stderr, /--to given twice — give it once/);
  assert.match(run('add', 'Move', '--to', 'other', 'spacing').stderr, /--to splits the text — put options after it/);
  assert.match(run('hint', '2', '--force', 'more', 'text').stderr, /--force splits the text/);
  assert.match(run('bubble', 'add', 'A', '--at=1', 'B').stderr, /--at splits the text/);
  assert.strictEqual(JSON.stringify([read('main'), read('other')]), saved);
  // Options before the text, after it, or a same-value repeat still work.
  assert.strictEqual(run('bubble', '--to', 'other', 'add', 'Lead').status, 0);
  assert.strictEqual(run('add', '--to', 'other', 'Pre', 'text').status, 0);
  assert.strictEqual(run('add', 'Post', 'text', '--to', 'other', '--to', 'other').status, 0);
  assert.deepStrictEqual(read('other').bubbles.slice(-3).map(b => b.title), ['Lead', 'Pre text', 'Post text']);
});

test('--to refuses: missing or closed target, commands that do not take it; nothing is written', () => {
  const { run, read } = twoTracks();
  const before = () => JSON.stringify([read('main'), read('other')]);
  const saved = before();
  assert.match(run('add', 'Z', '--to', 'nope').stderr, /no track "nope" — create it first/);
  assert.match(run('add', 'Z', '--to', '../evil').stderr, /bad track name/);
  assert.match(run('add', 'Z', '--to').stderr, /--to needs a track name/);
  assert.match(run('add', 'Z', '--to', '--force').stderr, /--to needs a track name/);
  for (const args of [['done'], ['fog', '1'], ['remove', '1'], ['rename', '1', 'Y'], ['show']]) {
    assert.match(run(...args, '--to', 'other').stderr, /--to works only with add, insert, hint, boundary and move/, args.join(' '));
  }
  assert.strictEqual(before(), saved);
  run('switch', 'other');
  run('close', 'other', '--force');
  run('switch', 'main');
  const closed = before();
  assert.match(run('add', 'Z', '--to', 'other').stderr, /track "other" is closed \(read-only\)/);
  assert.match(run('move', '1', '--to', 'other').stderr, /track "other" is closed \(read-only\)/);
  assert.strictEqual(before(), closed);
});

test('move --to: bubbles go to the end of the other track with new ids; linked ones and bad input are refused', () => {
  const { run, read, current } = twoTracks();
  run('hint', '2', 'b note');
  run('done');
  const r = run('move', '1:2', '--to', 'other');
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /moved "A", "B" to track "other"\n\nO   S ◐──●──○ F/);
  assert.match(r.stdout, /^M   S ◐ F   ◐ C$/m); // then the current track, now without them
  assert.deepStrictEqual(read('main').bubbles, [{ title: 'C', state: 'todo', owner: 'agent', id: 3 }]);
  assert.deepStrictEqual(read('other').bubbles, [
    { title: 'X', state: 'todo', owner: 'agent', id: 1 },
    { title: 'A', state: 'done', owner: 'agent', id: 2 },
    { title: 'B', state: 'todo', owner: 'agent', id: 3, hints: ['b note'] },
  ]);
  assert.strictEqual(current(), 'main');

  const saved = JSON.stringify([read('main'), read('other')]);
  assert.match(run('move', '1', '--to', 'main').stderr, /"main" is the current track — use: move N to M/);
  assert.match(run('move', '1', 'to', '2', '--to', 'other').stderr, /usage: move .*--to <track>/);
  assert.match(run('move', '5', '--to', 'other').stderr, /no bubble at "5"/);
  run('diverge', '1', 'side');
  run('switch', 'main');
  const linked = JSON.stringify([read('main'), read('other')]);
  assert.match(run('move', '1', '--to', 'other').stderr, /"C" has a fork or side track linked to this track/);
  assert.strictEqual(JSON.stringify([read('main'), read('other')]), linked);
  assert.notStrictEqual(linked, saved); // the diverge itself did write main
});

test('handoff note survives switching away and is shown on resume', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-handoff-'));
  const run = (...args) => spawnSync(process.execPath, [CLI, '--dir', dir, ...args], { encoding: 'utf8' });
  run('switch', 'idea');
  run('add', 'a');
  assert.match(run('handoff', 'parser', 'done').stdout, /fresh chat run: \/bubble switch idea/);
  run('switch', 'other');
  assert.match(run('switch', 'idea').stdout, /✎ handoff \(.* UTC\): parser done/);
  run('handoff', '-');
  assert.doesNotMatch(run('show').stdout, /handoff/);
});

test('a change prints the notes of the active and the changed bubbles only; show prints them all', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-short-'));
  const run = (...args) => spawnSync(process.execPath, [CLI, '--dir', dir, ...args], { encoding: 'utf8' }).stdout;
  const notes = (out) => ['note a', 'note b', 'note c', 'why: open', '✎ handoff'].filter((note) => out.includes(note));
  run('switch', 'idea');
  for (const title of ['A one', 'B two', 'C three']) run('add', title);
  ['note a', 'note b', 'note c'].forEach((note, index) => run('hint', String(index + 1), note));
  run('add', '?', 'open');
  assert.deepStrictEqual(notes(run('handoff', 'next: parse')), ['note a', '✎ handoff']);

  const changed = run('boundary', '3', 'src/c.ts');
  assert.deepStrictEqual(notes(changed), ['note a', 'note c']);
  assert.match(changed, /\n\nunchanged, not printed: the notes of 2 other bubbles and the handoff note — show prints everything\n/);
  assert.match(changed, / {2}2 {3}○ todo {3}B two\n/); // the head line stays
  assert.deepStrictEqual(notes(run('move', '3', 'to', '2')), ['note a']); // only its place changed
  assert.deepStrictEqual(notes(run('done')), ['note c']); // the popped bubble's notes have served, the new active one's print
  assert.deepStrictEqual(notes(run('hint', '1', 'late')), ['note a', 'note c']); // a done bubble that changes prints too
  for (const full of [run('show'), run('switch', 'idea')]) {
    assert.deepStrictEqual(notes(full), ['note a', 'note b', 'note c', 'why: open', '✎ handoff']);
    assert.doesNotMatch(full, /not printed/);
  }

  run('switch', 'other');
  assert.doesNotMatch(run('add', 'D four', '--to', 'idea'), /not printed/); // that track's notes may not be in the chat
  run('create', 'plan', 'Plan', '--draft');
  run('add', 'E five');
  run('hint', '1', 'note a');
  run('add', 'F six');
  run('hint', '2', 'note b');
  assert.deepStrictEqual(notes(run('add', 'G seven')), ['note a', 'note b']); // a draft is the proposal: all of it
});

test('goal and guards are stored on the track and shown on resume', () => {
  const { run, track } = repo();
  assert.match(run('goal', 'Parse', 'v2', 'files').stdout, /⚑ goal: Parse v2 files/);
  run('guard', "don't", 'touch', 'src/site');
  run('guard', 'no', 'new', 'deps');
  assert.deepStrictEqual(track().guards, ["don't touch src/site", 'no new deps']);
  assert.match(run('switch').stdout, /¦ guards \(before you act\):\n {4}1 {2}don't touch src\/site\n {4}2 {2}no new deps/);
  assert.doesNotMatch(run('show').stdout, /guards/); // only on switch, guard and guard show
  assert.doesNotMatch(run('add', 'D').stdout, /guards/);
  assert.match(run('guard', 'show').stdout, /^¦ guards \(before you act\):\n {4}1 {2}don't touch src\/site/);
  assert.match(run('guard', 'drop', '1').stdout, /dropped guard 1: don't touch src\/site/);
  assert.deepStrictEqual(track().guards, ['no new deps']);
  assert.match(run('guard', 'drop', '5').stderr, /no guard 5/);
  assert.match(run('guard', '-').stderr, /guards drop with: guard drop N/);
  assert.match(run('guard', 'drop', '--all').stderr, /re-run with --force/);
  assert.deepStrictEqual(track().guards, ['no new deps']);
  assert.match(run('guard', 'drop', '--all', '--force').stdout, /dropped 1 guard/);
  assert.match(run('guard', 'drop', '--all').stdout, /no guards to drop/);
  assert.strictEqual('guards' in track(), false);
  assert.doesNotMatch(run('show').stdout, /guards/);
  assert.match(run('goal', 'Ship', 'it').stderr, /already has a goal: "Parse v2 files" — a new goal is a new track: diverge <name>/);
  assert.match(run('goal', '-').stderr, /set once and can't be cleared/);
  assert.match(run('goal', 'Parse', 'v2', 'and', 'v3', '--force').stdout, /goal "Parse v2 files" → "Parse v2 and v3"/);
  assert.strictEqual(track().goal, 'Parse v2 and v3');
  assert.match(run('guard').stderr, /guard needs text/);
  assert.match(run('guard', 'show').stdout, /no guards/);
});

test('research prints the workflow and the bubble context; findings are noted on the bubble', () => {
  const { run, track } = repo();
  run('goal', 'Ship C');
  run('guard', 'no', 'new', 'deps');
  run('hint', '2', 'use the old parser');
  const r = run('research', '2', 'focus', 'on', 'speed');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /^research #2 "B" — run this once; extend the human's intent, never overrule it\nthe human adds: focus on speed/);
  assert.match(r.stdout, /finding 2 <tip — source>/);
  assert.match(r.stdout, /insert at 3 <title>/);
  assert.match(r.stdout, /⚑ goal: Ship C\n¦ guards \(before you act\):\n {4}1 {2}no new deps\n#2 "B" \(todo\)\n↳ 1 use the old parser/);
  assert.match(r.stdout, /before: #1 "A" \(todo\)\nafter: #3 "C" \(todo\)/);
  assert.match(r.stdout, /⏸ stop/);
  assert.match(run('research').stdout, /#1 "A" \(todo, active\)/); // no N: the active bubble
  assert.match(run('research', '9').stderr, /no bubble at "9"/);
  const before = JSON.stringify(track());
  run('research', '1');
  assert.strictEqual(JSON.stringify(track()), before); // research changes nothing itself

  assert.match(run('finding', '2', 'cache the AST — docs/parser.md').stdout, /finding 1 on "B": cache the AST — docs\/parser.md/);
  run('finding', '2', 'stream input — node:readline');
  assert.deepStrictEqual(track().bubbles[1].findings, ['cache the AST — docs/parser.md', 'stream input — node:readline']);
  assert.match(run('show').stdout, /↳ 1 use the old parser\n {8}found 1: cache the AST — docs\/parser.md\n {8}found 2: stream input/);
  assert.match(run('research', '2').stdout, /found 1: cache the AST/); // findings feed the next research
  assert.match(run('finding', '2', '1', '-').stdout, /dropped finding 1 on "B": cache the AST/);
  assert.match(run('finding', '2', '5', '-').stderr, /no finding 5 on "B"/);
  assert.match(run('finding', '2', '-').stdout, /dropped 1 finding on "B"/);
  assert.strictEqual('findings' in track().bubbles[1], false);
  assert.match(run('finding', '2', '-').stdout, /no findings on "B" to drop/);
  assert.match(run('finding', '2').stderr, /finding needs text/);
  assert.match(run('finding', 'x').stderr, /usage: finding N/);

  run('fog', '3');
  assert.match(run('finding', '3', 'json is what the team reads').stdout, /finding 1 on "C"/); // fog takes findings too
  assert.match(run('research', '3').stdout, /#3 "C" \(fog\)/);
});

test('fork: child track links to the parent bubble by relative path and becomes current', () => {
  const { run, track } = repo();
  const res = run('fork', '2', 'b-sub');
  assert.strictEqual(res.status, 0, res.stderr);
  assert.match(res.stdout, /forked "B" into track "b-sub"/);
  assert.match(res.stdout, /fork of #2 "B" in track\.json/);
  assert.strictEqual(track().bubbles[1].fork, 'b-sub.json');
  assert.strictEqual(track().bubbles[1].id, 2);
  assert.strictEqual(track().bubbles[1].state, 'todo');
  assert.match(run('show').stdout, /^B {3}S F/); // current is now the child, titled after the parent bubble
  assert.match(run('switch', 'track').stdout, /B ⑂ b-sub\.json/);
  assert.match(run('fork', '2', 'again').stderr, /already forked/);
  assert.match(run('fork', '3', 'b-sub').stderr, /already exists/);
  // ids survive reordering and are never reused
  run('move', '2', 'to', '1');
  assert.deepStrictEqual(track().bubbles.map((b) => b.id), [2, 1, 3]);
  run('remove', '3');
  run('add', 'D');
  assert.deepStrictEqual(track().bubbles.map((b) => b.id), [2, 1, 4]);
  // the label shows where the bubble is now, and falls back to its title once it's gone
  run('switch', 'b-sub');
  assert.match(run('show').stdout, /fork of #1 "B" in track\.json/);
  run('switch', 'track');
  assert.match(run('remove', '1').stderr, /"B" has an open fork or side track: b-sub\.json — close or delete it first/);
  assert.match(run('fog', '1').stderr, /"B" has an open fork: b-sub\.json/);
  run('close', 'b-sub', '--force'); // a closed fork no longer holds its bubble
  assert.strictEqual(run('remove', '1').status, 0);
  run('switch', 'b-sub');
  assert.match(run('show').stdout, /fork of "B" in track\.json/);
});

test('diverge: side track links back by origin; the bubble keeps any state and can have several', () => {
  const { run, track } = repo();
  run('done');
  const res = run('diverge', '1', 'side-a');
  assert.strictEqual(res.status, 0, res.stderr);
  assert.match(res.stdout, /diverged from "A" into track "side-a"/);
  assert.match(res.stdout, /↗ diverged from #1 "A" in track\.json/);
  run('switch', 'track');
  run('diverge', '1', 'side-b');
  run('switch', 'track');
  assert.deepStrictEqual(track().bubbles[0], { title: 'A', state: 'done', owner: 'agent', id: 1, sides: ['side-a.json', 'side-b.json'] });
  assert.match(run('show').stdout, /A ↗ side-a\.json ↗ side-b\.json/);
  run('move', '1', 'to', '3');
  run('rename', '3', 'A2');
  assert.match(run('switch', 'side-a').stdout, /↗ diverged from #3 "A2" in track\.json/);
});

test('diverge takes an optional title; fork refuses one', () => {
  const { run } = repo();
  assert.match(run('diverge', '1', 'side', 'Web', 'UI').stdout, /^Web UI {3}S F/m);
  assert.match(run('tracks').stdout, /side +Web UI/);
  run('switch', 'track');
  const fork = run('fork', '1', 'sub', 'Other');
  assert.strictEqual(fork.status, 1);
  assert.match(fork.stderr, /fork takes no title/);
});

test('fork links: the parent bubble waits for its fork; titles and completion flow back', () => {
  const { run, track } = repo();
  run('fork', '1', 'a-sub');
  // an empty child isn't finished: the parent bubble can't pop yet
  run('switch', 'track');
  assert.match(run('done').stderr, /waits for its fork a-sub\.json/);
  run('switch', 'a-sub');
  run('title', 'A deeper');
  assert.strictEqual(track().bubbles[0].title, 'A deeper');
  run('add', 'Step 1');
  run('add', 'Step 2');
  run('done');
  assert.strictEqual(track().bubbles[0].state, 'todo');
  const res = run('done');
  assert.match(res.stdout, /fork finished — popped "A deeper" in track\.json/);
  assert.strictEqual(track().bubbles[0].state, 'done');
  // parent rename flows into the fork
  run('switch', 'track');
  assert.strictEqual(run('fork', '2', 'b-sub').status, 0);
  run('switch', 'track');
  run('rename', '2', 'B wider');
  run('switch', 'b-sub');
  assert.match(run('show').stdout, /^B wider {3}S F/m);
  assert.match(run('show').stdout, /fork of #2 "B wider"/);
});

test('abilities: bubble:<name> prints the workflow; project beats user; broken and missing ones explain', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-abilities-'));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-home-'));
  const run = (...args) =>
    spawnSync(process.execPath, [CLI, '--dir', dir, ...args], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '', CODEX_THREAD_ID: '', HOME: home, USERPROFILE: home } });
  const write = (base, name, text) => {
    fs.mkdirSync(path.join(base, '.bubble-tracks', 'abilities'), { recursive: true });
    fs.writeFileSync(path.join(base, '.bubble-tracks', 'abilities', `${name}.md`), text);
  };
  run('init', 'P');
  run('add', 'Login');
  run('hint', '1', 'OAuth only');
  run('add', '?');
  assert.match(run('abilities').stdout, /^no abilities yet — add <name>\.md to /);
  assert.match(run('bubble:research').stderr, /no ability "research" \(none yet/);
  write(home, 'research', '---\ndescription: user one\ntype: track\n---\nUser research.\n');
  write(home, 'verify', '---\nname: check\ntype: bubble\n---\nRun the tests.\n');
  write(home, 'bad', '---\ntype: nope\n---\nx\n');
  write(dir, 'research', '---\ndescription: Research the bubble\ntype: bubble\n---\nLook it up.\n');

  const r = run('/bubble:research', 'the', 'auth', 'flow');
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /^ability "research" \(type: bubble\)/);
  assert.match(r.stdout, /Research the bubble/);
  assert.match(r.stdout, /the human adds: the auth flow/);
  assert.match(r.stdout, /\n\nLook it up\.\n\n── context: active bubble on track "track" — P ──\n#1 "Login" \(todo\)\n↳ 1 OAuth only\n\n↺ one-off — run the workflow above once on this bubble, /);
  assert.doesNotMatch(r.stdout, /User research/);

  const list = run('abilities').stdout.split('\n');
  assert.deepStrictEqual(list.slice(0, 3).map((l) => l.trim().split(/\s+/).slice(0, 3)), [
    ['bad', 'broken', 'user'],
    ['check', 'bubble', 'user'],
    ['research', 'bubble', 'project'],
  ]);
  assert.match(list[2], /Research the bubble$/);
  assert.match(list[0], /type must be bubble or track/);

  assert.match(run('bubble:check').stdout, /Run the tests\./); // frontmatter name beats the filename
  assert.match(run('bubble:bad').stderr, /ability "bad" is broken .*type must be bubble or track/);
  assert.match(run('bubble:nope').stderr, /abilities: bad, check, research/);
  assert.match(run('bubble:').stderr, /usage: bubble:<ability>/);

  // type: track gets the whole track, and exits 0 even when the active bubble is fog
  write(dir, 'review', '---\ntype: track\n---\nReview it.\n');
  run('done');
  const t = run('bubble:review');
  assert.strictEqual(t.status, 0);
  assert.match(t.stdout, /Review it\.\n\n── context: track "track" — P ──\nP {3}S/);
  assert.match(t.stdout, /→ 2 .* fog/);
  assert.match(t.stdout, /is fog — the human plans it/);
  assert.match(t.stdout, /\n\n↺ one-off — run the workflow above once on this track, .*invokes it\.\n$/);

  // type: bubble needs an active bubble, and prints nothing when there is none
  run('remove', '2');
  const none = run('bubble:research');
  assert.strictEqual(none.status, 1);
  assert.strictEqual(none.stdout, '');
  assert.match(none.stderr, /track "track" has no active bubble — a bubble ability needs one/);
});

test('ownership: switch, create and init set who does the work; agent is the default and is not stored', () => {
  const { run, track } = repo();
  const dir = run('show'); // an agent track never mentions ownership
  assert.doesNotMatch(dir.stdout, /ownership/);
  assert.ok(!('ownership' in track()));
  assert.match(run('--ownership=user', 'switch').stdout, /resumed track "track"\nownership agent → user — /); // bare switch: the current track
  assert.strictEqual(track().ownership, 'user');
  assert.match(run('show', '--ascii').stdout, /^\+ ownership: user — /m);
  assert.match(run('add', 'D').stdout, /◆ ownership: user/); // every mutation prints it too
  assert.doesNotMatch(run('switch', 'track').stdout, /ownership (stays|user →)/); // a plain resume changes nothing
  assert.strictEqual(track().ownership, 'user');
  for (const bad of [['switch', 'track', '--ownership', 'me'], ['create', 'x', '--ownership', 'me']]) {
    assert.match(run(...bad).stderr, /unknown ownership "me" \(use: agent, hybrid, user\)/);
  }
  assert.match(run('tracks').stdout, /^→ track /m); // the refused create made nothing and moved nothing
  assert.doesNotMatch(run('tracks').stdout, /^  x /m);
  assert.match(run('done', '--ownership', 'agent').stderr, /--ownership works only with switch, create and init/);
  assert.match(run('switch', 'track', '--ownership').stderr, /--ownership needs a mode: agent, hybrid, user/);
  run('switch', 'track', '--ownership', 'agent');
  assert.ok(!('ownership' in track()));
  assert.match(run('switch', 'new-one', '--ownership', 'hybrid').stdout, /created track "new-one" .*\nownership: hybrid — /); // switch creates with it
  run('close', 'new-one', '--force');
  const closed = run('switch', 'new-one', '--ownership', 'user');
  assert.match(closed.stderr, /track "new-one" is closed \(read-only\) — its ownership stays hybrid/);
});

test('ownership lock: after the first done only agent → hybrid ← user passes, with or without --force', () => {
  for (const [start, other] of [['agent', 'user'], ['user', 'agent']]) {
    const { run, track } = repo();
    run('switch', 'track', '--ownership', start);
    run('switch', 'track', '--ownership', other); // free while nothing is done
    run('switch', 'track', '--ownership', start);
    run('done');
    for (const force of [[], ['--force']]) {
      const r = run('switch', 'track', '--ownership', other, ...force);
      assert.strictEqual(r.status, 1);
      assert.match(r.stderr, new RegExp(`ownership is locked at ${start} since the first done — only hybrid is still open; a different mode is a new track: diverge <name>`));
    }
    assert.strictEqual(track().ownership, start === 'agent' ? undefined : start); // a refusal writes nothing
    assert.match(run('switch', 'track', '--ownership', start).stdout, new RegExp(`ownership stays ${start} — `)); // the same mode is no change
    assert.match(run('switch', 'track', '--ownership', 'hybrid').stdout, new RegExp(`ownership ${start} → hybrid — `));
    for (const leave of ['agent', 'user']) {
      assert.match(run('switch', 'track', '--ownership', leave).stderr, /a hybrid track stays hybrid — own N and own N - move single bubbles; a different mode is a new track: diverge <name>/);
    }
    assert.strictEqual(track().ownership, 'hybrid');
  }
});

test('ownership lock: a hybrid track stays hybrid even with nothing done, so its owners are never dropped', () => {
  const { run, track } = repo();
  run('own', '2', '--force');
  for (const leave of ['agent', 'user']) {
    const r = run('switch', 'track', '--ownership', leave, '--force');
    assert.strictEqual(r.status, 1);
    assert.match(r.stderr, /a hybrid track stays hybrid — /);
  }
  assert.strictEqual(track().ownership, 'hybrid');
  assert.strictEqual(track().bubbles[1].owner, 'user');
});

test('own: the owner field, the line shapes and colors, and how it follows the mode', () => {
  const { run, track, dir } = repo(); // A B C on an agent track
  const owners = () => track().bubbles.map((b) => b.owner).join(' ');
  run('done');
  const refused = run('own', '3'); // turning the agent track hybrid is permanent: refused without --force
  assert.strictEqual(refused.status, 1);
  assert.match(refused.stderr, /this turns the agent track hybrid for good .* re-run with --force/);
  assert.deepStrictEqual(track().bubbles[2], { title: 'C', state: 'todo', owner: 'agent', id: 3 });
  assert.ok(!('ownership' in track()));
  const took = run('own', '3', '--force'); // mid-walk, on a later bubble: the agent track turns hybrid
  assert.match(took.stdout, /"C" is the human's to do\nownership agent → hybrid — /);
  assert.match(took.stdout, /S ●──◐──◇ F/);
  assert.deepStrictEqual(track().bubbles[2], { title: 'C', state: 'todo', owner: 'user', id: 3 }); // the owner changes, no new state
  assert.strictEqual(owners(), 'agent agent user'); // turning hybrid keeps who had the others
  assert.match(run('show', '--ascii').stdout, /S \*--@--h F/);
  assert.strictEqual(run('own', '2').status, 0); // already hybrid: nothing permanent, so no --force
  assert.match(run('show', '--ascii').stdout, /S \*--H--h F {3}A < H B > C/);
  // color: the human's symbols are red inside the blue track and the yellow context
  const color = spawnSync(process.execPath, [CLI, '--dir', dir, 'show'], {
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_CODE_SESSION_ID: '', CODEX_THREAD_ID: '', BUBBLES_COLOR: '1', NO_COLOR: '', BUBBLES_ASCII: '' },
  });
  assert.match(color.stdout, /\x1b\[34mS ●──\x1b\[31m◈\x1b\[34m──\x1b\[31m◇\x1b\[34m F\x1b\[0m {3}\x1b\[33mA ‹ \x1b\[31m◈\x1b\[33m B › C\x1b\[0m/);
  run('done'); // the human's bubble, popped: a filled diamond, and it keeps its owner
  assert.match(run('show').stdout, /S ●──◆──◈ F/);
  assert.match(run('own', '2', '-').stderr, /"B" is done — a done bubble keeps its owner/);
  run('add', 'D'); // a new bubble on a hybrid track has no owner until the human chooses
  assert.strictEqual(track().bubbles[3].owner, null);
  assert.match(run('own', '4', 'user+agent').stdout, /"D" is shared: the human drives, the agent works with them/);
  run('fog', '3'); // fog looks the same for both, and keeps its owner
  assert.match(run('show').stdout, /S ●──◆──❓──◇ F/);
  assert.strictEqual(owners(), 'agent user user user+agent');
});

test('own: takes each owner by name, for one bubble or a range; any other word or a track that has it already is refused', () => {
  const { run, track } = repo(); // A B C on an agent track
  const owners = () => track().bubbles.map((b) => b.owner).join(' ');
  assert.match(run('own', '1', 'agent').stderr, /every bubble on an agent track is the agent's already/);
  assert.match(run('own', '1', 'user+agent').stderr, /this turns the agent track hybrid for good .* re-run with --force/);
  assert.strictEqual(owners(), 'agent agent agent');
  assert.match(run('own', '1:2', 'user+agent', '--force').stdout, /"A", "B" are shared: .*\nownership agent → hybrid — /);
  assert.strictEqual(owners(), 'user+agent user+agent agent');
  for (const [word, owner] of [['user', 'user'], ['agent', 'agent'], ['user+agent', 'user+agent'], ['-', 'agent']]) {
    assert.strictEqual(run('own', '1', word).status, 0, word);
    assert.strictEqual(track().bubbles[0].owner, owner, word);
  }
  run('own', 'user+agent'); // no N: the active bubble
  assert.strictEqual(owners(), 'user+agent user+agent agent');
  assert.match(run('own', '1', 'human').stderr, /unknown owner "human" \(use: user, user\+agent, agent\)/);
  assert.match(run('own', '1', 'user', 'agent').stderr, /usage: own \[N \| N:M\]/);
  assert.strictEqual(owners(), 'user+agent user+agent agent');
});

test('own: mode changes carry the owners, and move --to follows the target track', () => {
  const { run, track, dir } = repo();
  const owners = () => track().bubbles.map((b) => b.owner).join(' ');
  run('switch', 'track', '--ownership', 'user');
  assert.match(run('show').stdout, /S ◈──◇──◇ F/);
  assert.match(run('show').stdout, /A\n  2 /); // no owner line on a user track: the mode says it
  assert.strictEqual(owners(), 'user user user');
  run('switch', 'track', '--ownership', 'agent'); // nothing done yet: the two modes swap, and every bubble with them
  assert.strictEqual(owners(), 'agent agent agent');
  run('switch', 'track', '--ownership', 'user');
  run('switch', 'track', '--ownership', 'hybrid'); // user → hybrid: nothing silently moves to the agent
  assert.strictEqual(owners(), 'user user user');
  run('own', '2', '-');
  assert.strictEqual(owners(), 'user agent user');
  assert.match(run('show').stdout, /S ◈──○──◇ F/);
  run('own', '1');
  run('create', 'plain');
  run('create', 'mixed', '--ownership', 'hybrid');
  run('switch', 'track');
  run('move', '3', '--to', 'mixed'); // the human's stays theirs
  run('move', '2', '--to', 'mixed'); // the agent's: delegated here, not over there, so it starts over
  run('add', '?', 'which format');
  run('move', '2', '--to', 'mixed'); // a fog nobody has taken
  run('move', '1', '--to', 'plain'); // an agent track decides for all its bubbles
  run('add', 'Nobody has chosen');
  run('move', '1', '--to', 'plain'); // also for one without an owner
  run('add', 'Pair');
  run('own', '1', 'user+agent');
  run('move', '1', '--to', 'mixed'); // a pair stays a pair
  const other = (name) => JSON.parse(fs.readFileSync(path.join(dir, '.bubble-tracks', `${name}.json`), 'utf8')).bubbles.map((b) => b.owner);
  assert.deepStrictEqual(other('mixed'), ['user', null, null, 'user+agent']);
  assert.deepStrictEqual(other('plain'), ['agent', 'agent']);
});

test('own: every new bubble gets the owner of its mode, none on a hybrid track; a fog gets one when it is filled', () => {
  const { run, dir } = repo();
  let name;
  const owners = () => JSON.parse(fs.readFileSync(path.join(dir, '.bubble-tracks', `${name}.json`), 'utf8')).bubbles.map((b) => b.owner);
  for (const [mode, owner] of [['agent', 'agent'], ['user', 'user'], ['hybrid', null]]) {
    name = `${mode}-led`;
    run('create', name, '--ownership', mode);
    run('add', 'Last');
    run('insert', 'at', '1', 'First');
    run('add', '?', 'which format');
    assert.deepStrictEqual(owners(), [owner, owner, null], mode);
    run('fill', '3', 'Pick format');
    assert.deepStrictEqual(owners(), [owner, owner, owner], mode);
  }
  run('add', '?', 'who signs');
  run('own', '4'); // the human takes the fog itself
  run('fill', '4', 'Sign it');
  assert.strictEqual(owners()[3], 'user');
});

test('review prints the workflow and what a yes leads to; it refuses where nothing was built', () => {
  const { run, track } = repo();
  run('goal', 'Ship C');
  run('hint', '2', 'use the old parser');
  run('boundary', '2', 'src/parse.ts');
  let r = run('review');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /^review #1 "A" — run this once, when its work is finished and before done\n/);
  assert.match(r.stdout, /⚑ goal: Ship C\n#1 "A" \(todo, active\)/);
  assert.match(r.stdout, /after a yes: "B" \[src\/parse\.ts\]\n↳ 1 use the old parser\n/);
  assert.match(r.stdout, /⏸ stop — show the review to the human and wait/);
  assert.strictEqual(track().bubbles[0].state, 'todo'); // it changes nothing
  assert.strictEqual(run('review', '2').status, 1);
  run('fog', '2');
  assert.match(run('review').stdout, /after a yes: an unplanned step, the human plans it/);
  run('done');
  r = run('review');
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /#2 is fog — nothing was built to review; the human plans it first/);
  run('fill', '2', 'B');
  run('done');
  assert.match(run('review').stdout, /after a yes: nothing follows — this finishes the plan/);
  run('done');
  assert.match(run('review').stderr, /is closed \(read-only\) — nothing left to review/);
  const draft = repo();
  draft.run('create', 'plan', 'Plan', '--draft');
  draft.run('add', 'X');
  assert.match(draft.run('review').stderr, /is a draft — no work to review before the human approves it: approve/);
});

test('the heavy chat line: past 120k tokens only, and silent whenever the size is unknown', () => {
  const { dir } = repo();
  const configDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-claude-'));
  const project = path.join(configDir, 'projects', 'made-up');
  fs.mkdirSync(project, { recursive: true });
  const review = (env = {}) => {
    const r = spawnSync(process.execPath, [CLI, '--dir', dir, 'review'], {
      encoding: 'utf8',
      env: { ...process.env, BUBBLES_ASCII: '', CLAUDE_CONFIG_DIR: configDir, CLAUDE_CODE_SESSION_ID: 'chat-1', CODEX_THREAD_ID: '', ...env },
    });
    assert.strictEqual(r.status, 0, r.stderr);
    assert.match(r.stdout, /⏸ stop — show the review/);
    return /This chat holds (\d+k) tokens/.exec(r.stdout)?.[1];
  };
  const answer = (usage, rest = {}) => JSON.stringify({ type: 'assistant', message: { usage }, ...rest });
  const log = (...lines) => fs.writeFileSync(path.join(project, 'chat-1.jsonl'), lines.join('\n') + '\n');
  const heavy = answer({ input_tokens: 1_000, cache_read_input_tokens: 140_000, cache_creation_input_tokens: 10_000 });

  assert.strictEqual(review(), undefined, 'no log');
  log(heavy);
  assert.strictEqual(review(), '151k', 'all three input counts add up');
  assert.strictEqual(review({ CLAUDE_CODE_SESSION_ID: '' }), undefined, 'another tool');
  assert.strictEqual(review({ CLAUDE_CODE_SESSION_ID: '../made-up/chat-1' }), undefined, 'an id that is a path');
  assert.strictEqual(review({ CLAUDE_CONFIG_DIR: path.join(configDir, 'missing') }), undefined, 'no log folder');
  log(answer({ input_tokens: 120_000 }));
  assert.strictEqual(review(), undefined, 'at the limit');
  log(heavy, answer({ input_tokens: 30_000 }));
  assert.strictEqual(review(), undefined, 'the last answer counts');
  log(heavy, answer({ input_tokens: 30_000 }, { isSidechain: true }), answer({ input_tokens: 0 }), '{"type":"assis');
  assert.strictEqual(review(), '151k', 'a subagent, a failed answer and a half-written line are skipped');
  log(heavy, JSON.stringify({ type: 'system', subtype: 'compact_boundary' }));
  assert.strictEqual(review(), undefined, 'compacted since the last answer');
  log(JSON.stringify({ type: 'user', text: 'é'.repeat(1_000_000) }), heavy);
  assert.strictEqual(review(), '151k', 'a log longer than the part that is read');
  log('null', 'not json', JSON.stringify({ type: 'assistant', message: { tokens: 151_008 } }));
  assert.strictEqual(review(), undefined, 'a changed format');
});

test('the heavy chat line in Codex: the size from its own log, and $bubble in the advice', () => {
  const { dir } = repo();
  const codexHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-codex-'));
  const review = (env = {}) => {
    const r = spawnSync(process.execPath, [CLI, '--dir', dir, 'review'], {
      encoding: 'utf8',
      env: { ...process.env, BUBBLES_ASCII: '', CLAUDE_CODE_SESSION_ID: '', CODEX_HOME: codexHome, CODEX_THREAD_ID: 'thread-1', ...env },
    });
    assert.strictEqual(r.status, 0, r.stderr);
    return /This chat holds .* switch track`/.exec(r.stdout)?.[0];
  };
  const entry = (type, payload) => JSON.stringify({ timestamp: '2026-01-02T03:04:05.000Z', type, payload });
  const count = (tokens) => entry('event_msg', { type: 'token_count', info: { total_token_usage: { total_tokens: 900_000 }, last_token_usage: { total_tokens: tokens } } });
  const limitsOnly = entry('event_msg', { type: 'token_count', info: null });
  const log = (day, name, ...lines) => {
    const folder = path.join(codexHome, 'sessions', ...day.split('-'));
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, name), lines.join('\n') + '\n');
  };
  const heavy = 'This chat holds 151k tokens. Run `/clear`, then `$bubble switch track`';

  assert.strictEqual(review(), undefined, 'no log');
  log('2026-01-02', 'rollout-2026-01-02T03-04-05-thread-1.jsonl', count(151_008), limitsOnly);
  log('2026-01-03', 'rollout-2026-01-03T03-04-05-thread-2.jsonl', count(200_000));
  assert.strictEqual(review(), heavy, 'the last count, not the running total, and not another chat');
  assert.strictEqual(review({ CLAUDE_CODE_SESSION_ID: 'chat-1' }), heavy, 'started from a Claude Code chat');
  assert.strictEqual(review({ CODEX_THREAD_ID: '' }), undefined, 'another tool');
  log('2026-01-02', 'rollout-2026-01-02T03-04-05-thread-1.jsonl', count(151_008), entry('compacted', {}));
  assert.strictEqual(review(), undefined, 'compacted, not counted again yet');
  log('2026-01-02', 'rollout-2026-01-02T03-04-05-thread-1.jsonl', count(151_008), entry('compacted', {}), count(20_000));
  assert.strictEqual(review(), undefined, 'compacted and counted again');
  log('2026-01-02', 'rollout-2026-01-02T04-04-05-thread-1_rollout-2.jsonl', count(151_008));
  assert.strictEqual(review(), heavy, 'a rolled back chat goes on in its newer file');
});
