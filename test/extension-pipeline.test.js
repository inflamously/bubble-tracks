// Exercise the registry from real commands and from immutable operation proposals.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { runBubbleCommand } from '../skills/bubble/scripts/lib/cli/bubbles.js';
import { ExtensionRegistry, ExtensionStatus } from '../skills/bubble/scripts/lib/extensions/index.js';
import { snapshot } from '../skills/bubble/scripts/lib/extensions/snapshot.js';
import { GitExtension } from '../skills/bubble/scripts/lib/extensions/git/extension.js';
import * as lib from '../skills/bubble/scripts/lib/index.js';

const gitExtension = new GitExtension();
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
  lib.saveTrack(file('track'), original);
  lib.saveTrack(file('other'), destination);
  const registry = new ExtensionRegistry(extensions);
  const run = (cmd, args, opts = {}) => runBubbleCommand(cmd, args, { dir, opts, renderOpts: {}, registry });
  const read = (name = 'track') => fs.readFileSync(file(name), 'utf8');
  return { run, read };
}

test('insert sends the same proposed add to every handler before applying any replies', t => {
  const seen = [];
  const { run, read } = session(t, [
    { name: 'first', onAdd(context) {
      seen.push(context);
      return { ...success, data: { checked: true } };
    } },
    gitExtension,
    { name: 'second', onAdd(context) {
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
  const audit = { name: 'audit', onAdd: context => ({ ...success, data: { added: context.bubble.id } }) };
  const { run, read } = session(t, [gitExtension, audit]);
  const before = read();

  run('add', ['Check order'], { to: 'other' });

  assert.equal(read(), before);
  assert.deepEqual(JSON.parse(read('other')).extensions.audit, { added: 8 });
});

test('move and remove expose the affected bubbles after the proposed edit', t => {
  const seen = [];
  function observe(context) {
    seen.push(context);
    return success;
  }
  const { run } = session(t, [gitExtension, { name: 'audit', onMove: observe, onRemove: observe }]);

  run('mv', ['2', 'to', '1']);
  run('rm', ['1']);

  assert.deepEqual(seen.map(context => context.operation), ['move', 'remove']);
  assert.equal(seen[0].bubbles[0], seen[0].track.bubbles[0]);
  assert.equal(seen[1].bubbles[0].id, 5);
  assert.deepEqual(seen[1].track.bubbles.map(item => item.id), [2]);
});

test('invalid input never reaches a hook', t => {
  const { run } = session(t, [{
    name: 'unexpected',
    onAdd: assert.fail,
    onMove: assert.fail,
    onMoveTo: assert.fail,
  }]);
  assert.throws(() => run('insert', ['at', '9', 'Check label']), /bad position/);
  assert.throws(() => run('move', ['1', 'to', '9']), /bad position/);
  assert.throws(() => run('move', ['9'], { to: 'other' }), /no bubble/);
});

test('reordering and removing from frozen inputs only renumber the proposed notes', () => {
  const moved = lib.ops.move(original, 1, 2);
  const removed = lib.ops.remove(original, 2);

  assert.deepEqual(moved.track.bubbles[1].hints, ['see bubble 1']);
  assert.equal(moved.track.handoff.note, 'resume bubble 2');
  assert.deepEqual(removed.track.bubbles[0].hints, ['see bubble "Pack order" (removed)']);
  assert.deepEqual(original.bubbles[0].hints, ['see bubble 2']);
});

test('a transfer maps local IDs to preserve Git identities on the destination', () => {
  const proposal = lib.ops.moveTo(original, '1:2', destination, 'other');
  const registry = new ExtensionRegistry([gitExtension]);
  let saved;
  registry.onMoveTo(proposal, (source, target) => { saved = { source, target }; });

  assert.deepEqual(proposal.transfers, [{ sourceId: 2, targetId: 8 }, { sourceId: 5, targetId: 9 }]);
  assert.deepEqual(original.bubbles[0].hints, ['see bubble 2']);
  assert.deepEqual(saved.target.bubbles.map(bubble => bubble.id), [8, 9]);
  assert.deepEqual(saved.source.extensions.git.bubbles, {});
  assert.deepEqual(saved.target.extensions.git.bubbles, { 8: { uuid: 'first' }, 9: { uuid: 'second' } });
  assert.equal(original.bubbles.length, 2);
  assert.equal(destination.nextId, 8);
});

test('a transfer dispatches once and keeps each extension’s replacements on the intended track', t => {
  let calls = 0;
  const audit = { name: 'audit', onMoveTo(context) {
    calls++;
    assert.equal(context.operation, 'moveTo');
    const [{ sourceId, targetId }] = context.transfers;
    const moved = context.target.bubbles.find(bubble => bubble.id === targetId);
    assert.deepEqual(moved.hints, ['see bubble "Pack order" (on track "track")']);
    return { ...success, sourceData: { lost: sourceId }, targetData: { gained: targetId } };
  } };
  const { run, read } = session(t, [gitExtension, audit]);

  run('move', ['1'], { to: 'other' });

  assert.equal(calls, 1);
  assert.deepEqual(JSON.parse(read()).extensions.audit, { lost: 2 });
  assert.deepEqual(JSON.parse(read('other')).extensions.audit, { gained: 8 });
});

test('an error reply after Git rejects an add without saving', t => {
  const reject = { name: 'guard', onAdd: () => ({ status: ExtensionStatus.Error, reason: 'Rejected' }) };
  const { run, read } = session(t, [gitExtension, reject]);
  const before = read();

  assert.throws(() => run('add', ['Check order']), /Rejected/);
  assert.equal(read(), before);
});

test('a thrown transfer hook leaves both files unchanged', t => {
  const reject = { name: 'guard', onMoveTo() { throw new Error('Rejected'); } };
  const { run, read } = session(t, [gitExtension, reject]);
  const before = [read(), read('other')];

  assert.throws(() => run('move', ['1'], { to: 'other' }), /Rejected/);
  assert.deepEqual([read(), read('other')], before);
});

test('invalid destination data blocks both writes after successful source validation', t => {
  const git = { name: 'git', onMoveTo: () => ({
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
  const review = { name: 'review', onAdd: () => ({
    status: ExtensionStatus.Warn, reason: 'Check the title', data: { pending: true },
  }) };
  const { run, read } = session(t, [gitExtension, review]);

  run('add', ['New address']);

  assert.deepEqual(JSON.parse(read()).extensions.review, { pending: true });
});

test('a suggested command is displayed without executing it or storing it in the track', t => {
  const review = { name: 'review', onAdd: () => ({
    status: ExtensionStatus.Warn, reason: 'Duplicate entry.', propose: 'Remove the first entry with bubble remove 1.',
  }) };
  const { run, read } = session(t, [gitExtension, review]);
  const log = t.mock.method(console, 'log', () => {});

  run('add', ['New address']);

  assert.match(log.mock.calls[0].arguments[0], /Duplicate entry\. Remove the first entry with bubble remove 1\./);
  assert.deepEqual(JSON.parse(read()).bubbles.map(item => item.id), [2, 5, 6]);
  assert.doesNotMatch(read(), /bubble remove 1/);
});

test('add prints each extension reason once in registration order', t => {
  const { run } = session(t, [
    { name: 'review', onAdd: () => ({ status: ExtensionStatus.Warn, reason: 'Check the title' }) },
    gitExtension,
    { name: 'audit', onAdd: () => ({ ...success, reason: 'Address verified' }) },
  ]);
  const log = t.mock.method(console, 'log', () => {});

  run('add', ['New address']);

  const output = log.mock.calls.map(call => call.arguments[0]).join('\n');
  assert.deepEqual(output.split('\n').filter(line => /^(success|warning):/.test(line)), [
    'warning: [review] Check the title',
    'success: [git] Checked track data',
    'success: [audit] Address verified',
  ]);
});

test('a rejected transfer reports its reason without printing earlier successes', t => {
  const { run } = session(t, [
    gitExtension,
    { name: 'guard', onMoveTo: () => ({ status: ExtensionStatus.Error, reason: 'Address required' }) },
  ]);
  const log = t.mock.method(console, 'log', () => {});

  assert.throws(() => run('move', ['1'], { to: 'other' }), /\[guard\] Address required/);
  assert.equal(log.mock.callCount(), 0);
});

test('an error reply on transfer leaves both files untouched', t => {
  const { run, read } = session(t, [
    gitExtension,
    { name: 'guard', onMoveTo: () => ({ status: ExtensionStatus.Error, reason: 'Address required' }) },
  ]);
  const before = [read(), read('other')];

  assert.throws(() => run('move', ['1'], { to: 'other' }), /Address required/);

  assert.deepEqual([read(), read('other')], before);
});

test('--force still honors a transfer rejection from another extension', t => {
  const { run, read } = session(t, [
    gitExtension,
    { name: 'guard', onMoveTo: () => ({ status: ExtensionStatus.Error, reason: 'Missing address' }) },
  ]);
  const before = [read(), read('other')];

  assert.throws(() => run('move', ['1'], { to: 'other', force: true }), /\[guard\] Missing address/);
  assert.deepEqual([read(), read('other')], before);
});

test('a transfer rejects a replacement that does not name a side', t => {
  const audit = { name: 'audit', onMoveTo: () => ({ ...success, data: { lost: 2 } }) };
  const { run, read } = session(t, [gitExtension, audit]);
  const before = [read(), read('other')];

  assert.throws(() => run('move', ['1'], { to: 'other' }), /sourceData or targetData/);
  assert.deepEqual([read(), read('other')], before);
});
