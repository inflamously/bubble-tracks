// The built-in extension contract, independent of CLI parsing and track storage.

import assert from 'node:assert/strict';
import test from 'node:test';
import { ExtensionRegistry, ExtensionStatus } from '../skills/bubble/scripts/lib/extensions/index.js';

const success = { status: ExtensionStatus.Success, reason: 'Checked' };

function mockBubbleTrack() {
  const bubble = { id: 1, title: 'Print label', state: 'todo', owner: 'agent', hints: ['Use A4'] };
  const track = { bubbles: [bubble], guards: ['Keep labels legible'] };
  return { operation: 'add', track, bubble };
}

function mockMoveTo() {
  const originals = [2, 5].map(id => ({ ...mockBubbleTrack().bubble, id }));
  const copies = originals.map((bubble, index) => ({ ...bubble, id: index + 10 }));
  const transfers = originals.map((original, index) => ({ original, copy: copies[index] }));
  const source = { bubbles: [] };
  const target = { bubbles: copies };
  return { operation: 'moveTo', source, target, transfers };
}

function snapshotOf(input) {
  let snapshot;
  const registry = new ExtensionRegistry([{
    name: 'observer',
    main(context) {
      snapshot = context;
      return success;
    },
  }]);
  registry.dispatch(input);
  return snapshot;
}

test('registration rejects duplicate extension names', () => {
  const git = { name: 'git', main: () => success };
  assert.throws(() => new ExtensionRegistry([git, git]), /Duplicate extension "git"/);
});

test('registration requires a main function', () => {
  assert.throws(() => new ExtensionRegistry([{ name: 'git' }]), /needs a main function/);
});

test('registration rejects invalid extension names', () => {
  for (const name of ['', 'Git', 'git status', '../git', '__proto__']) {
    const extension = { name, main: () => success };
    assert.throws(() => new ExtensionRegistry([extension]), /Invalid extension name/);
  }
});

test('an empty registry returns no results', () => {
  const registry = new ExtensionRegistry([]);
  assert.equal(registry.dispatch(mockBubbleTrack()).size, 0);
});

test('replacing a handler after registration leaves the registered function intact', () => {
  const extension = { name: 'git', main: () => success };
  const registry = new ExtensionRegistry([extension]);
  extension.main = () => ({ status: 'error', reason: 'Replacement' });

  assert.deepEqual(registry.dispatch(mockBubbleTrack()).get('git'), success);
});

test('the registry captures the validator and runs it once for its namespace', () => {
  const calls = [];
  const extension = {
    name: 'audit',
    main: () => ({ ...success, data: { count: 1 } }),
    validate: data => calls.push(data.count),
  };
  const registry = new ExtensionRegistry([extension]);
  extension.validate = assert.fail;

  registry.onAdd(mockBubbleTrack(), () => calls.push('write'));

  assert.deepEqual(calls, [1, 'write']);
});

test('dispatch preserves registration order even if the caller reorders the list', () => {
  const calls = [];
  const extensions = ['git', 'audit'].map(name => ({
    name,
    main() {
      calls.push(name);
      return success;
    },
  }));
  const registry = new ExtensionRegistry(extensions);
  extensions.reverse();

  const results = registry.dispatch(mockBubbleTrack());

  assert.deepEqual(calls, ['git', 'audit']);
  assert.deepEqual([...results.keys()], calls);
});

test('all handlers receive the same snapshot', () => {
  const seen = [];
  function observe(context) {
    seen.push(context);
    return success;
  }
  const registry = new ExtensionRegistry([
    { name: 'git', main: observe },
    { name: 'audit', main: observe },
  ]);

  registry.dispatch(mockBubbleTrack());

  assert.equal(seen.length, 2);
  assert.equal(seen[0], seen[1]);
});

test('later edits to the input leave the snapshot unchanged', () => {
  const input = mockBubbleTrack();
  const snapshot = snapshotOf(input);

  input.bubble.hints.push('Later edit');

  assert.deepEqual(snapshot, mockBubbleTrack());
});

test('the snapshot blocks writes to nested objects and arrays', () => {
  const snapshot = snapshotOf(mockBubbleTrack());

  assert.throws(() => { snapshot.bubble.title = 'Changed'; }, TypeError);
  assert.throws(() => snapshot.track.bubbles.pop(), TypeError);
  assert.throws(() => snapshot.bubble.hints.push('Change size'), TypeError);
  assert.throws(() => snapshot.track.guards.pop(), TypeError);
});

test('add references the new bubble in the track snapshot', () => {
  const snapshot = snapshotOf(mockBubbleTrack());
  assert.equal(snapshot.bubble, snapshot.track.bubbles[0]);
});

test('move references the reordered bubbles in the track snapshot', () => {
  const { track } = mockBubbleTrack();
  const snapshot = snapshotOf({ operation: 'move', track, bubbles: [track.bubbles[0]] });

  assert.equal(snapshot.bubbles[0], snapshot.track.bubbles[0]);
});

test('moveTo pairs each original bubble with its destination copy', () => {
  const snapshot = snapshotOf(mockMoveTo());
  const ids = snapshot.transfers.map(pair => [pair.original.id, pair.copy.id]);

  assert.deepEqual(ids, [[2, 10], [5, 11]]);
  assert.equal(snapshot.transfers[1].copy, snapshot.target.bubbles[1]);
});

test('moveTo blocks writes to the source and transferred originals', () => {
  const snapshot = snapshotOf(mockMoveTo());

  assert.throws(() => snapshot.source.bubbles.push(snapshot.transfers[0].original), TypeError);
  assert.throws(() => { snapshot.transfers[0].original.id = 99; }, TypeError);
});

test('editing a reply during or after dispatch leaves the recorded result unchanged', () => {
  const reply = { status: ExtensionStatus.Warn, reason: 'Review order' };
  const registry = new ExtensionRegistry([
    { name: 'first', main: () => reply },
    {
      name: 'second',
      main() {
        reply.status = ExtensionStatus.Error;
        reply.reason = 'Conflict';
        return reply;
      },
    },
  ]);

  const results = registry.dispatch(mockBubbleTrack());
  reply.reason = 'Edited after dispatch';

  assert.deepEqual(results.get('first'), { status: 'warn', reason: 'Review order' });
  assert.deepEqual(results.get('second'), { status: 'error', reason: 'Conflict' });
});

test('the registry filters out unexpected result fields', () => {
  const reply = { ...success, extra: 'ignored' };
  const registry = new ExtensionRegistry([{ name: 'audit', main: () => reply }]);

  const results = registry.dispatch(mockBubbleTrack());

  assert.deepEqual(results.get('audit'), success);
});

test('a thrown error stops dispatch before the next handler runs', () => {
  const registry = new ExtensionRegistry([
    { name: 'first', main: () => success },
    { name: 'second', main: () => { throw new Error('Conflict'); } },
    { name: 'last', main: () => assert.fail('ran after a throw') },
  ]);

  assert.throws(() => registry.dispatch(mockBubbleTrack()), /Conflict/);
});

test('a failed mutation in a handler leaves the caller’s input unchanged', () => {
  const input = mockBubbleTrack();
  const registry = new ExtensionRegistry([{ name: 'audit', main: context => context.track.bubbles.pop() }]);

  assert.throws(() => registry.dispatch(input), TypeError);
  assert.deepEqual(input, mockBubbleTrack());
});

test('dispatch rejects a missing result', () => {
  const registry = new ExtensionRegistry([{ name: 'git', main: () => undefined }]);
  assert.throws(() => registry.dispatch(mockBubbleTrack()), /Invalid result from extension "git"/);
});

test('dispatch rejects asynchronous results', () => {
  const registry = new ExtensionRegistry([{ name: 'git', main: async () => success }]);
  assert.throws(() => registry.dispatch(mockBubbleTrack()), /Invalid result from extension "git"/);
});

test('dispatch rejects an unknown status', () => {
  const reply = { status: 'unknown', reason: 'Bad status' };
  const registry = new ExtensionRegistry([{ name: 'git', main: () => reply }]);
  assert.throws(() => registry.dispatch(mockBubbleTrack()), /expected success, warn or error/);
});

test('dispatch requires a nonempty reason', () => {
  for (const reply of [{ status: 'warn' }, { status: 'warn', reason: '  ' }]) {
    const registry = new ExtensionRegistry([{ name: 'git', main: () => reply }]);
    assert.throws(() => registry.dispatch(mockBubbleTrack()), /missing reason/);
  }
});
