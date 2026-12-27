// Exercise the registry from real commands and from immutable operation proposals.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { runBubbleCommand } from '../skills/bubble/scripts/lib/cli/bubbles.js';
import { ExtensionRegistry, ExtensionStatus } from '../skills/bubble/scripts/lib/extensions/index.js';
import { snapshot } from '../skills/bubble/scripts/lib/extensions/snapshot.js';
import { gitExtension } from '../skills/bubble/scripts/lib/git/extension.js';
import { move, moveTo, remove, saveTrack } from '../skills/bubble/scripts/lib/index.js';

const success = { status: ExtensionStatus.Success, reason: 'Checked' };
const original = snapshot({
  bubbles: [
    { id: 2, title: 'Print label', state: 'todo', owner: 'agent', hints: ['see bubble 2'] },
    { id: 5, title: 'Pack order', state: 'todo', owner: 'agent' },
  ],
  nextId: 6,
  handoff: { note: 'resume bubble 1', at: 'now' },
  extensions: { git: { bubbles: { 2: { uuid: 'first' }, 5: { uuid: 'second' } } } },
});
const destination = snapshot({ bubbles: [], nextId: 8, extensions: { git: { bubbles: {} } } });

function session(t, extensions) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubble-pipeline-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = name => path.join(dir, '.bubble-tracks', name + '.json');
  saveTrack(file('track'), original);
  saveTrack(file('other'), destination);
  const registry = new ExtensionRegistry(extensions);
  const run = (cmd, args, opts = {}) => runBubbleCommand(cmd, args, { dir, opts, renderOpts: {}, registry });
  const read = (name = 'track') => fs.readFileSync(file(name), 'utf8');
  return { run, read };
}

test('insert sends the same proposed add to every handler before applying any replies', t => {
  const seen = [];
  const { run, read } = session(t, [
    { name: 'first', main(context) {
      seen.push(context);
      return { ...success, data: { checked: true } };
    } },
    gitExtension,
    { name: 'second', main(context) {
      seen.push(context);
      return success;
    } },
  ]);

  run('insert', ['at', '1', 'Read address']);

  assert.equal(seen.length, 2);
  assert.equal(seen[0], seen[1]);
  const context = seen[1];
  assert.equal(context.operation, 'add');
  assert.equal(context.bubble, context.track.bubbles[0]);
  assert.ok(Object.isFrozen(context.track.bubbles[1].hints));
  assert.equal(context.track.extensions.first, undefined);
  assert.equal(context.track.extensions.git.bubbles[6], undefined);
  const saved = JSON.parse(read());
  assert.deepEqual(saved.extensions.first, { checked: true });
  assert.ok(saved.extensions.git.bubbles[6].uuid);
});

test('add --to applies the hook to the named track only', t => {
  const audit = { name: 'audit', main: context => ({ ...success, data: { added: context.bubble.id } }) };
  const { run, read } = session(t, [gitExtension, audit]);
  const before = read();

  run('add', ['Check order'], { to: 'other' });

  assert.equal(read(), before);
  assert.deepEqual(JSON.parse(read('other')).extensions.audit, { added: 8 });
});

test('move and remove expose the affected bubbles after the proposed edit', t => {
  const seen = [];
  const { run } = session(t, [gitExtension, { name: 'audit', main(context) {
    seen.push(context);
    return success;
  } }]);

  run('mv', ['2', 'to', '1']);
  run('rm', ['1']);

  assert.deepEqual(seen.map(context => context.operation), ['move', 'remove']);
  assert.equal(seen[0].bubbles[0], seen[0].track.bubbles[0]);
  assert.equal(seen[1].bubbles[0].id, 5);
  assert.deepEqual(seen[1].track.bubbles.map(item => item.id), [2]);
});

test('invalid input never reaches a hook', t => {
  const { run } = session(t, [{ name: 'unexpected', main: assert.fail }]);
  assert.throws(() => run('insert', ['at', '9', 'Check label']), /bad position/);
  assert.throws(() => run('move', ['1', 'to', '9']), /bad position/);
  assert.throws(() => run('move', ['9'], { to: 'other' }), /no bubble/);
});

test('reordering and removing from frozen inputs only renumber the proposed notes', () => {
  const moved = move(original, 1, 2);
  const removed = remove(original, 2);

  assert.deepEqual(moved.track.bubbles[1].hints, ['see bubble 1']);
  assert.equal(moved.track.handoff.note, 'resume bubble 2');
  assert.deepEqual(removed.track.bubbles[0].hints, ['see bubble "Pack order" (removed)']);
  assert.deepEqual(original.bubbles[0].hints, ['see bubble 2']);
});

test('a transfer preserves the original notes and maps old IDs to the proposed destination copies', () => {
  const proposal = moveTo(original, '1:2', destination, 'other');
  const registry = new ExtensionRegistry([gitExtension]);
  let saved;
  registry.onMoveTo(proposal, (source, target) => { saved = { source, target }; });

  assert.deepEqual(proposal.transfers[0].original.hints, ['see bubble 2']);
  assert.deepEqual(proposal.transfers.map(pair => [pair.original.id, pair.copy.id]), [[2, 8], [5, 9]]);
  assert.equal(proposal.transfers[1].copy, saved.target.bubbles[1]);
  assert.deepEqual(saved.source.extensions.git.bubbles, {});
  assert.deepEqual(saved.target.extensions.git.bubbles, { 8: { uuid: 'first' }, 9: { uuid: 'second' } });
  assert.equal(original.bubbles.length, 2);
  assert.equal(destination.nextId, 8);
});

test('a transfer dispatches once and keeps each extension’s replacements on the intended track', t => {
  let calls = 0;
  const audit = { name: 'audit', main(context) {
    calls++;
    assert.equal(context.operation, 'moveTo');
    assert.equal(context.transfers[0].copy, context.target.bubbles[0]);
    assert.deepEqual(context.transfers[0].original.hints, ['see bubble 2']);
    assert.deepEqual(context.transfers[0].copy.hints, ['see bubble "Pack order" (on track "track")']);
    return { ...success, sourceData: { lost: 2 }, targetData: { gained: 8 } };
  } };
  const { run, read } = session(t, [gitExtension, audit]);

  run('move', ['1'], { to: 'other' });

  assert.equal(calls, 1);
  assert.deepEqual(JSON.parse(read()).extensions.audit, { lost: 2 });
  assert.deepEqual(JSON.parse(read('other')).extensions.audit, { gained: 8 });
});

test('an error reply after Git rejects an add without saving', t => {
  const reject = { name: 'guard', main: () => ({ status: ExtensionStatus.Error, reason: 'Rejected' }) };
  const { run, read } = session(t, [gitExtension, reject]);
  const before = read();

  assert.throws(() => run('add', ['Check order']), /Rejected/);
  assert.equal(read(), before);
});

test('a thrown transfer hook leaves both files unchanged', t => {
  const reject = { name: 'guard', main() { throw new Error('Rejected'); } };
  const { run, read } = session(t, [gitExtension, reject]);
  const before = [read(), read('other')];

  assert.throws(() => run('move', ['1'], { to: 'other' }), /Rejected/);
  assert.deepEqual([read(), read('other')], before);
});

test('invalid destination data blocks both writes after successful source validation', t => {
  const git = { name: 'git', main: () => ({
    ...success, sourceData: { bubbles: { 5: { uuid: 'second' } } }, targetData: { bubbles: {} },
  }) };
  const { run, read } = session(t, [git]);
  const before = [read(), read('other')];

  assert.throws(() => run('move', ['1'], { to: 'other' }), /identity for bubble ID 8/);
  assert.deepEqual([read(), read('other')], before);
});

test('a missing Git update cannot skip final validation', t => {
  const { run, read } = session(t, []);
  const before = read();

  assert.throws(() => run('add', ['New address']), /identity for bubble ID 6/);
  assert.equal(read(), before);
});

test('a warning can update its own namespace', t => {
  const review = { name: 'review', main: () => ({
    status: ExtensionStatus.Warn, reason: 'Check the title', data: { pending: true },
  }) };
  const { run, read } = session(t, [gitExtension, review]);

  run('add', ['New address']);

  assert.deepEqual(JSON.parse(read()).extensions.review, { pending: true });
});

test('a transfer rejects a replacement that does not name a side', t => {
  const audit = { name: 'audit', main: () => ({ ...success, data: { lost: 2 } }) };
  const { run, read } = session(t, [gitExtension, audit]);
  const before = [read(), read('other')];

  assert.throws(() => run('move', ['1'], { to: 'other' }), /sourceData or targetData/);
  assert.deepEqual([read(), read('other')], before);
});
