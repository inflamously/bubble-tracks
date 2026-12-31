// Extension state as it crosses dispatch, the core and track storage.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  applyExtensionData,
  ExtensionRegistry,
  ExtensionStatus,
  snapshotExtensionData,
} from '../skills/bubble/scripts/lib/extensions/index.js';
import { checkNamespaces } from '../skills/bubble/scripts/lib/extensions/validate.js';
import { GitExtension } from '../skills/bubble/scripts/lib/extensions/git/extension.js';
import * as lib from '../skills/bubble/scripts/lib/index.js';

const gitExtension = new GitExtension();
const success = { status: ExtensionStatus.Success, reason: 'Recorded' };
const bubble = { id: 1, title: 'Print label', state: 'todo', owner: 'agent' };
const uuid = '550e8400-e29b-41d4-a716-446655440000';

function trackFile(t, track) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bubble-state-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'track.json');
  fs.writeFileSync(file, JSON.stringify(track));
  return file;
}

function dispatch(track, extensions) {
  const registry = new ExtensionRegistry(extensions);
  return registry.dispatch({ operation: 'add', track, bubble: track.bubbles[0] });
}

test('a reply can only replace the namespace of the registered handler', () => {
  const track = { bubbles: [bubble], extensions: { audit: { previous: true }, labels: { size: 'A4' } } };
  const data = { bubbles: [], labels: { size: 'A3' } };
  const reply = { ...success, name: 'labels', data };
  const results = dispatch(track, [{ name: 'audit', onAdd: () => reply }]);

  const updated = applyExtensionData(track, results);

  assert.deepEqual(updated, { bubbles: [bubble], extensions: { audit: data, labels: { size: 'A4' } } });
  assert.deepEqual(track.extensions.audit, { previous: true });
});

test('a handler cannot write to nested data from another namespace', () => {
  const track = { bubbles: [bubble], extensions: { labels: { sizes: ['A4'] } } };
  function onAdd(context) {
    context.track.extensions.labels.sizes.push('A3');
    return success;
  }

  assert.throws(() => dispatch(track, [{ name: 'audit', onAdd }]), TypeError);
});

test('the first reply is captured before a later handler edits its data', () => {
  const data = { sizes: ['A4'] };
  const track = { bubbles: [bubble] };
  const results = dispatch(track, [
    { name: 'labels', onAdd: () => ({ ...success, data }) },
    {
      name: 'audit',
      onAdd() {
        data.sizes.push('A3');
        return success;
      },
    },
  ]);

  assert.deepEqual(results.get('labels').data.sizes, ['A4']);
});

test('changing a result after application leaves the track unchanged', () => {
  const track = { bubbles: [bubble] };
  const data = { sizes: ['A4'] };
  const results = dispatch(track, [{ name: 'labels', onAdd: () => ({ ...success, data }) }]);
  const updated = applyExtensionData(track, results);

  results.get('labels').data.sizes.push('A3');

  assert.deepEqual(updated.extensions.labels.sizes, ['A4']);
});

test('an error rejects the batch without applying earlier replies', () => {
  const track = Object.freeze({ bubbles: [bubble] });
  const results = dispatch(track, [
    { name: 'labels', onAdd: () => ({ ...success, data: { size: 'A4' } }) },
    { name: 'audit', onAdd: () => ({ status: ExtensionStatus.Error, reason: 'Conflict' }) },
  ]);

  assert.throws(() => applyExtensionData(track, results), /Conflict/);
  assert.equal(track.extensions, undefined);
});

test('dispatch rejects data that cannot round-trip as a JSON object', () => {
  const cycle = {};
  cycle.self = cycle;
  for (const data of [null, [], 'text', { bad: undefined }, { bad: NaN }, { list: [Infinity] }, { date: new Date() }, cycle]) {
    const onAdd = () => ({ ...success, data });
    assert.throws(() => dispatch({ bubbles: [bubble] }, [{ name: 'audit', onAdd }]), /Invalid data for extension "audit"/);
  }
});

test('invalid namespaces cannot overwrite a saved track', t => {
  const file = trackFile(t, { bubbles: [] });
  const before = fs.readFileSync(file, 'utf8');

  assert.throws(() => lib.saveTrack(file, { bubbles: [], extensions: { 'bad name': {} } }), /Invalid data/);
  assert.equal(fs.readFileSync(file, 'utf8'), before);
});

test('loading a legacy Git track leaves the file untouched', t => {
  const original = { git: true, bubbles: [{ ...bubble, uuid }] };
  const file = trackFile(t, original);

  lib.loadTrack(file);

  assert.equal(fs.readFileSync(file, 'utf8'), JSON.stringify(original));
});

test('the next save moves legacy UUIDs into Git without changing other namespaces', t => {
  const labels = { sizes: ['A4', null], enabled: true };
  const file = trackFile(t, { git: true, bubbles: [{ ...bubble, uuid }], nextId: 7, extensions: { labels } });

  lib.saveTrack(file, lib.loadTrack(file));

  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), {
    bubbles: [bubble], nextId: 7, extensions: { labels, git: { bubbles: { 1: { uuid } } } },
  });
});

test('assigning missing IDs reserves the IDs of linked bubbles first', t => {
  const file = trackFile(t, { git: true, bubbles: [
    { title: 'Legacy', state: 'todo', uuid },
    { ...bubble, fork: 'child.json' },
  ] });

  const track = lib.loadTrack(file);

  assert.deepEqual(track.bubbles.map(item => item.id), [2, 1]);
  assert.equal(track.extensions.git.bubbles[2].uuid, uuid);
  assert.equal(track.nextId, 3);
});

test('Git skips operations on tracks without its namespace', () => {
  const results = dispatch({ bubbles: [bubble] }, [gitExtension]);

  assert.equal(results.has('git'), false);
});

test('removing a bubble clears its identity without editing the old namespace', () => {
  const identities = Object.freeze({ 1: Object.freeze({ uuid }) });
  const track = { bubbles: [bubble], extensions: { git: Object.freeze({ bubbles: identities }) } };

  const removed = lib.ops.remove(track, 1);
  const registry = new ExtensionRegistry([gitExtension]);
  let saved;
  registry.onRemove(removed, updated => { saved = updated; });

  assert.deepEqual(saved.extensions.git.bubbles, {});
  assert.deepEqual(identities, { 1: { uuid } });
});

test('a transfer leaves unrelated namespaces on their own tracks', () => {
  const source = { bubbles: [bubble], extensions: { git: { bubbles: { 1: { uuid } } }, labels: { size: 'A4' } } };
  const target = { nextId: 5, bubbles: [], extensions: { git: { bubbles: {} }, labels: { size: 'A3' } } };

  const proposal = lib.ops.moveTo(source, 1, target, 'other');
  const registry = new ExtensionRegistry([gitExtension]);
  let saved;
  registry.onMoveTo(proposal, (source, target) => { saved = { source, target }; });

  assert.deepEqual(saved.source.extensions.labels, { size: 'A4' });
  assert.deepEqual(saved.target.extensions.labels, { size: 'A3' });
});

test('the core refuses an identity indexed by position instead of local ID', () => {
  const track = { bubbles: [{ ...bubble, id: 7 }] };
  const data = { bubbles: { 1: { uuid } } };
  const results = dispatch(track, [{ name: 'git', onAdd: () => ({ ...success, data }) }]);

  assert.throws(() => applyExtensionData(track, results), /identity for bubble ID 7/);
});

test('standalone loading checks the Git namespace without a registry', t => {
  const file = trackFile(t, { bubbles: [bubble], extensions: { git: { bubbles: {} } } });

  assert.throws(() => lib.loadTrack(file), /identity for bubble ID 1/);
});

test('a saved checkpoint keeps its full commit hash separate from the UUID', t => {
  const file = trackFile(t, { bubbles: [] });
  for (const length of [40, 64]) {
    const identity = { uuid, commit: 'a'.repeat(length) };
    const track = lib.loadTrack(file);
    track.bubbles = [{ ...bubble, state: 'done' }];
    track.extensions = { git: { bubbles: { 1: identity } } };
    lib.saveTrack(file, track);

    assert.deepEqual(lib.loadTrack(file).extensions.git.bubbles[1], identity);
  }
});

test('loading refuses an abbreviated checkpoint hash', t => {
  const git = { bubbles: { 1: { uuid, commit: 'abcd123' } } };
  const file = trackFile(t, { bubbles: [bubble], extensions: { git } });

  assert.throws(() => lib.loadTrack(file), /full Git commit hash for bubble ID 1/);
});

test('two bubbles cannot share a stored Git UUID', t => {
  const file = trackFile(t, { bubbles: [] });
  const git = { bubbles: { 1: { uuid }, 2: { uuid } } };
  const track = { bubbles: [bubble, { ...bubble, id: 2 }], extensions: { git } };

  assert.throws(() => lib.saveTrack(file, track), /Duplicate Git UUID/);
});

test('a Git transfer refuses to invent a replacement for a missing source identity', () => {
  const source = { bubbles: [bubble], extensions: { git: { bubbles: {} } } };
  const target = { bubbles: [], extensions: { git: { bubbles: {} } } };
  const proposal = lib.ops.moveTo(source, 1, target, 'other');
  const registry = new ExtensionRegistry([gitExtension]);
  assert.throws(() => registry.onMoveTo(proposal, assert.fail), /Missing Git identity for bubble ID 1/);
});

test('a UUID collision on transfer leaves both tracks unchanged', () => {
  const source = { bubbles: [bubble], extensions: { git: { bubbles: { 1: { uuid } } } } };
  const target = structuredClone({ ...source, nextId: 2 });
  const before = structuredClone({ source, target });

  const proposal = lib.ops.moveTo(source, 1, target, 'other');
  const registry = new ExtensionRegistry([gitExtension]);
  assert.throws(() => registry.onMoveTo(proposal, assert.fail), /Duplicate Git UUID/);
  assert.deepEqual({ source, target }, before);
});

test('the core rejects a result that became invalid after dispatch', () => {
  const track = { bubbles: [bubble] };
  const onAdd = () => ({ ...success, data: { count: 1 } });
  const results = dispatch(track, [{ name: 'audit', onAdd }]);
  results.get('audit').status = 'unknown';

  assert.throws(() => applyExtensionData(track, results), /Invalid result/);
});

test('validation only reads the registered extension’s data and live IDs', () => {
  const track = { bubbles: [bubble], extensions: { labels: { sizes: ['A4'] }, audit: { count: 1 } } };
  let received;
  function validate(data, ids) {
    received = { data, ids };
  }

  checkNamespaces(track, [{ name: 'labels', onAdd: assert.fail, validate }]);

  assert.deepEqual(received, { data: { sizes: ['A4'] }, ids: [1] });
});

test('a validator cannot change nested data', () => {
  const track = { bubbles: [bubble], extensions: { labels: { sizes: ['A4'] } } };
  function validate(data) {
    data.sizes.push('A3');
  }

  assert.throws(() => checkNamespaces(track, [{ name: 'labels', onAdd: assert.fail, validate }]), TypeError);
});

test('the registry validates prepared data after all hooks and before writing', () => {
  const track = { bubbles: [bubble], extensions: { labels: { size: 'A4' } } };
  const calls = [];
  const labels = {
    name: 'labels',
    onAdd({ track }) {
      const { data } = snapshotExtensionData(this.name, track);
      calls.push(`update ${data.size}`);
      return { ...success, data: { size: 'A3' } };
    },
    validate(data) {
      calls.push(`validate ${data.size}`);
    },
  };
  const audit = {
    name: 'audit',
    onAdd() {
      calls.push('audit');
      return success;
    },
  };
  const registry = new ExtensionRegistry([labels, audit]);

  registry.onAdd({ track, bubble }, () => calls.push('write'));

  assert.deepEqual(calls, ['update A4', 'audit', 'validate A3', 'write']);
});

test('a missing namespace has no update input', () => {
  const track = { bubbles: [bubble], extensions: { audit: {} } };

  assert.equal(snapshotExtensionData('labels', track), undefined);
});

test('transfer updates only see their own data from each track', () => {
  const copy = { ...bubble, id: 8 };
  const source = { bubbles: [], extensions: { labels: { size: 'A4' }, audit: { count: 1 } } };
  const target = { bubbles: [copy], extensions: { labels: { size: 'A3' }, audit: { count: 2 } } };
  const transfers = [{ sourceId: 1, targetId: 8 }];
  const input = snapshotExtensionData('labels', target, { operation: 'moveTo', source, target, transfers });

  assert.deepEqual(input, {
    data: { size: 'A3' },
    source: { size: 'A4' },
    ids: [8],
    transfers: [{ sourceId: 1, targetId: 8 }],
  });
});

test('an update cannot change the source data of a transfer', () => {
  const source = { bubbles: [bubble], extensions: { labels: { sizes: ['A4'] } } };
  const target = { bubbles: [bubble], extensions: { labels: {} } };
  const transfers = [{ sourceId: 1, targetId: 1 }];
  const input = snapshotExtensionData('labels', target, { operation: 'moveTo', source, target, transfers });

  assert.throws(() => input.source.sizes.push('A3'), TypeError);
});

test('a rejected replacement leaves the original data intact', () => {
  const track = { bubbles: [bubble], extensions: { labels: { size: 'A4' } } };
  function validate(data) {
    if (data.size === 'A3') {
      throw new Error('Unsupported size');
    }
  }
  const labels = { name: 'labels', onAdd: () => ({ ...success, data: { size: 'A3' } }), validate };
  const registry = new ExtensionRegistry([labels]);

  assert.throws(() => registry.onAdd({ track, bubble, message: 'added' }, assert.fail), /Unsupported size/);
  assert.deepEqual(track.extensions.labels, { size: 'A4' });
});
