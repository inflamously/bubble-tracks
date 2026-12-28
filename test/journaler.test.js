// Recovery may only replace the two known versions of the tracks in a pending move.

import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { WorkspaceLock } from '../skills/bubble/scripts/lib/journaler/lock.js';
import { recoverTransfer, saveTransfer, serializeTransfer } from '../skills/bubble/scripts/lib/journaler/transfer.js';
import { readTrack, saveLockedTrack, saveTrack, trackPath } from '../skills/bubble/scripts/lib/store.js';

const cli = fileURLToPath(new URL('../skills/bubble/scripts/cli/bubble.js', import.meta.url));

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bubble-journal-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, '.bubble-tracks');
  const privateDir = path.join(dir, '.private');
  const journal = path.join(privateDir, 'transfer.json');
  const source = trackPath(dir, 'track');
  const target = trackPath(dir, 'other');
  const read = file => fs.readFileSync(file, 'utf8');
  const bubble = { id: 1, title: 'Print label', state: 'todo', owner: 'agent' };
  saveTrack(source, { bubbles: [bubble], nextId: 2 });
  saveTrack(target, { bubbles: [], nextId: 7 });
  const transfer = {
    source: { name: 'track', before: read(source), after: { bubbles: [], nextId: 2 } },
    target: { name: 'other', before: read(target), after: { bubbles: [{ ...bubble, id: 7 }], nextId: 8 } },
  };
  function publish() {
    fs.writeFileSync(journal, serializeTransfer(transfer));
  }
  const files = () => [read(source), read(target), read(journal)];
  return { dir, privateDir, source, target, journal, transfer, publish, files };
}

test('a stale transfer fails before publishing its journal', t => {
  const { dir, source, journal, transfer } = setup(t);
  saveTrack(source, { bubbles: [], title: 'Changed' }, transfer.source.before);
  assert.throws(() => saveTransfer(dir, transfer), /"track" changed/);
  assert.equal(fs.existsSync(journal), false);
});

test('a concurrent destination edit prevents publication and leaves the source intact', t => {
  const { dir, source, target, journal, transfer } = setup(t);
  const winner = spawnSync(process.execPath, [cli, 'add', 'Pack order', '--to', 'other'], { cwd: dir, encoding: 'utf8' });
  assert.equal(winner.status, 0, winner.stderr);
  const saved = readTrack(target).contents;

  assert.throws(() => saveTransfer(dir, transfer), /"other" changed/);
  assert.equal(fs.existsSync(journal), false);
  assert.equal(readTrack(source).contents, transfer.source.before);
  assert.equal(readTrack(target).contents, saved);
});

test('a competing move times out after one second without writing', t => {
  const { dir, source, target, journal, transfer } = setup(t);
  const { track } = readTrack(source);
  const lock = WorkspaceLock.acquire(dir);
  try {
    const start = performance.now();
    const rival = spawnSync(process.execPath, [cli, 'move', '1', '--to', 'other'], { cwd: dir, encoding: 'utf8', timeout: 5000 });
    assert.ok(performance.now() - start >= 1000);
    assert.equal(rival.status, 1);
    assert.match(rival.stderr, /another track write is in progress/);
    assert.equal(rival.stdout, '');
    track.title = 'New title';
    saveLockedTrack(lock, source, track);
  } finally {
    lock.release();
  }
  assert.equal(fs.existsSync(journal), false);
  assert.equal(readTrack(target).contents, transfer.target.before);
  assert.equal(readTrack(source).track.title, 'New title');
});

// Release the claim only once the CLI is actually waiting, even on a slow CI machine.
async function competingAdd({ dir, privateDir }, beforeRelease) {
  const lock = WorkspaceLock.acquire(dir);
  const signalWait = `
    const wait = Atomics.wait;
    Atomics.wait = (...args) => {
      Atomics.wait = wait;
      process.send('waiting');
      return wait(...args);
    };
    import(require('node:url').pathToFileURL(process.argv[1]));
  `;
  try {
    const child = spawn(process.execPath, ['-e', signalWait, cli, 'add', 'Pack order'], {
      cwd: dir, stdio: ['ignore', 'ignore', 'pipe', 'ipc'], timeout: 5000,
    });
    let stderr = '';
    let claims;
    child.stderr.on('data', data => { stderr += data; });
    child.once('message', () => {
      claims = fs.readdirSync(privateDir);
      beforeRelease?.(lock);
      lock.release();
    });
    const [status] = await once(child, 'close');
    assert.equal(claims?.length, 1, 'only the current holder keeps its claim while the CLI waits');
    assert.deepEqual(fs.readdirSync(privateDir), []);
    return { status, stderr };
  } finally {
    lock.release();
  }
}

test('a waiting CLI succeeds as soon as the writer releases an unchanged track', async t => {
  const workspace = setup(t);
  const result = await competingAdd(workspace);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readTrack(workspace.source).track.bubbles.map(b => b.title), ['Print label', 'Pack order']);
});

test('the waiting CLI still checks its input after acquiring the lock', async t => {
  const workspace = setup(t);
  const { track } = readTrack(workspace.source);
  track.title = 'New title';
  const result = await competingAdd(workspace, lock => saveLockedTrack(lock, workspace.source, track));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /changed since it was read/);
  assert.deepEqual(readTrack(workspace.source).track, track);
});

test('a released lock cannot authorize another write', t => {
  const { dir, source } = setup(t);
  const lock = WorkspaceLock.acquire(dir);
  lock.release();
  const { track, contents } = readTrack(source);
  track.title = 'Too late';
  assert.throws(() => saveLockedTrack(lock, source, track), /no workspace lock held/);
  assert.equal(readTrack(source).contents, contents);
});

test('a stale writer cannot recreate a deleted track', t => {
  const { target } = setup(t);
  const { track } = readTrack(target);
  fs.unlinkSync(target);
  assert.throws(() => saveTrack(target, track), /"other" changed/);
  assert.equal(fs.existsSync(target), false);
});

test('a create cannot replace a track that appeared after the initial lookup', t => {
  const { target, transfer } = setup(t);
  assert.throws(() => saveTrack(target, { bubbles: [] }), /"other" changed/);
  assert.equal(readTrack(target).contents, transfer.target.before);
});

test('an unpublished partial record can neither trigger recovery nor block the next transfer', t => {
  const { dir, privateDir, journal, transfer, target } = setup(t);
  fs.writeFileSync(`${journal}.tmp`, '{"source":');
  assert.equal(recoverTransfer(dir), undefined);
  saveTransfer(dir, transfer);
  assert.deepEqual(JSON.parse(fs.readFileSync(target, 'utf8')), transfer.target.after);
  assert.deepEqual(fs.readdirSync(privateDir), []);
});

test('a new transfer cannot replace another pending move', t => {
  const { dir, transfer, publish, files } = setup(t);
  publish();
  const before = files();
  transfer.target.after.title = 'New move';
  assert.throws(() => saveTransfer(dir, transfer), /transfer is pending/);
  assert.deepEqual(files(), before);
});

test('a live transfer keeps another CLI process from recovering it', t => {
  const { dir, privateDir, publish, files } = setup(t);
  publish();
  const before = files();
  const lock = WorkspaceLock.acquire(dir, { recovery: true });
  try {
    const result = spawnSync(process.execPath, [cli, 'show'], { cwd: privateDir, encoding: 'utf8', timeout: 5000 });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /another track write is in progress/);
    assert.deepEqual(files(), before);
  } finally {
    lock.release();
  }
});

test('an unexpected source edit stops recovery before the target changes', t => {
  const { dir, source, publish, files } = setup(t);
  publish();
  fs.appendFileSync(source, ' ');
  const before = files();
  assert.throws(() => recoverTransfer(dir), /"track" changed/);
  assert.deepEqual(files(), before);
});

test('a changed destination cannot cause recovery to delete the original', t => {
  const { dir, target, transfer, publish, files } = setup(t);
  publish();
  fs.writeFileSync(target, JSON.stringify({ ...transfer.target.after, title: 'Other edit' }));
  const before = files();
  assert.throws(() => recoverTransfer(dir), /"other" changed/);
  assert.deepEqual(files(), before);
});

test('journal paths cannot point outside the workspace', t => {
  const { dir, transfer, publish, files } = setup(t);
  transfer.source.name = '../elsewhere';
  publish();
  const before = files();
  assert.throws(() => recoverTransfer(dir), /bad track name/);
  assert.deepEqual(files(), before);
});

test('recovery validates both Git namespaces before either replacement', t => {
  const { dir, transfer, publish, files } = setup(t);
  transfer.source.after.extensions = { git: { bubbles: { 1: { uuid: 'leftover' } } } };
  publish();
  const before = files();
  assert.throws(() => recoverTransfer(dir), /missing bubbles/);
  assert.deepEqual(files(), before);
});

test('a journal missing the destination copy cannot remove the original', t => {
  const { dir, transfer, publish, files } = setup(t);
  transfer.target.after.bubbles = [];
  publish();
  const before = files();
  assert.throws(() => recoverTransfer(dir), /invalid transfer journal/);
  assert.deepEqual(files(), before);
});

test('a damaged destination bubble cannot replace the original', t => {
  const { dir, transfer, publish, files } = setup(t);
  transfer.target.after.bubbles[0] = null;
  publish();
  const before = files();
  assert.throws(() => recoverTransfer(dir), /invalid bubble/);
  assert.deepEqual(files(), before);
});

test('one changed letter in a pending title stops recovery before either write', t => {
  const { dir, journal, publish, files } = setup(t);
  publish();
  const record = JSON.parse(fs.readFileSync(journal, 'utf8'));
  record.target.after.bubbles[0].title = 'Paint label';
  fs.writeFileSync(journal, JSON.stringify(record));
  const before = files();

  assert.throws(() => recoverTransfer(dir), /checksum/);
  assert.deepEqual(files(), before);
});

test('a journal without a checksum cannot bypass the integrity check', t => {
  const { dir, journal, transfer, files } = setup(t);
  fs.writeFileSync(journal, JSON.stringify(transfer));
  const before = files();

  assert.throws(() => recoverTransfer(dir), /checksum/);
  assert.deepEqual(files(), before);
});

test('a save started before an interruption cannot write through a pending move', t => {
  const { source, publish, files } = setup(t);
  const { track } = readTrack(source);
  track.title = 'New title';
  publish();
  const before = files();

  assert.throws(() => saveTrack(source, track), /transfer is pending/);
  assert.deepEqual(files(), before);
});

test('a stale edit cannot put a transferred bubble back on the source', t => {
  const { dir, source, target, transfer } = setup(t);
  const { track } = readTrack(source);
  saveTransfer(dir, transfer);
  track.title = 'Old copy';

  assert.throws(() => saveTrack(source, track), /"track" changed/);
  assert.deepEqual(readTrack(source).track, transfer.source.after);
  assert.deepEqual(readTrack(target).track, transfer.target.after);
});

test('a stale destination edit cannot erase the transferred bubble', t => {
  const { dir, source, target, transfer } = setup(t);
  const { track, contents } = readTrack(target);
  saveTransfer(dir, transfer);

  assert.throws(() => saveTrack(target, { ...track, title: 'Old copy' }, contents), /"other" changed/);
  assert.deepEqual(readTrack(source).track, transfer.source.after);
  assert.deepEqual(readTrack(target).track, transfer.target.after);
});
