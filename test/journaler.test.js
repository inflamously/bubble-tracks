// Recovery may only replace the two known versions of the tracks in a pending move.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { withTransferLock } from '../skills/bubble/scripts/lib/journaler/lock.js';
import { recoverTransfer, saveTransfer } from '../skills/bubble/scripts/lib/journaler/transfer.js';
import { saveTrack, trackPath } from '../skills/bubble/scripts/lib/store.js';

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
    fs.mkdirSync(privateDir, { recursive: true });
    fs.writeFileSync(journal, JSON.stringify(transfer));
  }
  const files = () => [read(source), read(target), read(journal)];
  return { dir, privateDir, source, target, journal, transfer, publish, files };
}

test('a stale transfer fails before publishing its journal', t => {
  const { dir, source, journal, transfer } = setup(t);
  saveTrack(source, { bubbles: [], title: 'Changed' });
  assert.throws(() => saveTransfer(dir, transfer), /"track" changed/);
  assert.equal(fs.existsSync(journal), false);
});

test('an unpublished partial record can neither trigger recovery nor block the next transfer', t => {
  const { dir, privateDir, journal, transfer, target } = setup(t);
  fs.mkdirSync(privateDir);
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
  const { privateDir, publish, files } = setup(t);
  publish();
  const before = files();
  const result = withTransferLock(privateDir, () => spawnSync(process.execPath, [cli, 'show'], { cwd: privateDir, encoding: 'utf8' }));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /another transfer is in progress/);
  assert.deepEqual(files(), before);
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
  saveTrack(target, { ...transfer.target.after, title: 'Other edit' });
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
