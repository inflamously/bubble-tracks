// The built-in extension contract, independent of CLI parsing and track storage.

import assert from 'node:assert/strict';
import test from 'node:test';
import { MessageWriterService } from '../skills/bubble/scripts/lib/message-protocol/index.js';
import { ExtensionMessageService, ExtensionRegistry, ExtensionStatus } from '../skills/bubble/scripts/lib/extensions/index.js';

const success = { status: ExtensionStatus.Success, reason: 'Checked' };

function mockBubbleTrack() {
  const bubble = { id: 1, title: 'Print label', state: 'todo', owner: 'agent', hints: ['Use A4'] };
  const track = { bubbles: [bubble], guards: ['Keep labels legible'] };
  return { operation: 'add', track, bubble };
}

function mockMoveTo() {
  const transfers = [{ sourceId: 2, targetId: 10 }, { sourceId: 5, targetId: 11 }];
  const source = { bubbles: [] };
  const target = { bubbles: [10, 11].map(id => ({ ...mockBubbleTrack().bubble, id })) };
  return { operation: 'moveTo', source, target, transfers };
}

function snapshotOf(input) {
  let snapshot;
  function observe(context) {
    snapshot = context;
    return success;
  }
  const registry = new ExtensionRegistry([{
    name: 'observer',
    onAdd: observe,
    onMove: observe,
    onRemove: observe,
    onMoveTo: observe,
  }]);
  registry.dispatch(input);
  return snapshot;
}

test('registration rejects duplicate extension names', () => {
  const git = { name: 'git', onAdd: () => success };
  assert.throws(() => new ExtensionRegistry([git, git]), /Duplicate extension "git"/);
});

test('registration requires at least one operation hook', () => {
  assert.throws(() => new ExtensionRegistry([{ name: 'git' }]), /needs at least one operation hook/);
});

test('registration rejects an extension that only defines main', () => {
  const extension = { name: 'review', main: () => success };
  assert.throws(() => new ExtensionRegistry([extension]), /needs at least one operation hook/);
});

test('registration rejects a malformed hook even with another valid hook', () => {
  const extension = { name: 'review', onMove: () => success, onAdd: true };
  assert.throws(() => new ExtensionRegistry([extension]), /review.*onAdd/);
});

test('a non-storage extension can subscribe to just one operation', () => {
  const registry = new ExtensionRegistry([{ name: 'review', onAdd: () => success }]);
  assert.deepEqual([...registry.dispatch(mockBubbleTrack())], [['review', success]]);
  assert.equal(registry.dispatch(mockMoveTo()).size, 0);
});

test('each operation runs only its matching hook', () => {
  const { track } = mockBubbleTrack();
  const calls = [];
  function record(hook) {
    return context => {
      calls.push([hook, context.operation]);
      return success;
    };
  }
  const registry = new ExtensionRegistry([{
    name: 'review',
    onAdd: record('add'),
    onMove: record('move'),
    onMoveTo: record('moveTo'),
    onRemove: record('remove'),
  }]);

  registry.dispatch(mockBubbleTrack());
  registry.dispatch({ operation: 'move', track, bubbles: track.bubbles });
  registry.dispatch(mockMoveTo());
  registry.dispatch({ operation: 'remove', track, bubbles: [] });

  assert.deepEqual(calls, [['add', 'add'], ['move', 'move'], ['moveTo', 'moveTo'], ['remove', 'remove']]);
});

test('class hooks and validators keep the registered instance and original methods', () => {
  const calls = [];
  class Audit {
    name = 'audit';
    #count = 7;

    onAdd() {
      return { ...success, data: { count: this.#count } };
    }

    validate(data) {
      calls.push([this.#count, data.count]);
    }
  }
  const audit = new Audit();
  const registry = new ExtensionRegistry([audit]);
  audit.onAdd = assert.fail;
  audit.validate = assert.fail;

  registry.onAdd(mockBubbleTrack(), () => calls.push('write'));
  assert.deepEqual(calls, [[7, 7], 'write']);
});

test('an unrelated main method never runs for an unhandled operation', () => {
  const registry = new ExtensionRegistry([{ name: 'audit', onAdd: () => success, main: assert.fail }]);
  assert.equal(registry.dispatch(mockMoveTo()).size, 0);
});

test('registration rejects invalid extension names', () => {
  for (const name of ['', 'Git', 'git status', '../git', '__proto__']) {
    const extension = { name, onAdd: () => success };
    assert.throws(() => new ExtensionRegistry([extension]), /Invalid extension name/);
  }
});

test('an empty registry returns no results', () => {
  const registry = new ExtensionRegistry([]);
  assert.equal(registry.dispatch(mockBubbleTrack()).size, 0);
});

test('a structured report exposes the reasons and leaves out extension data', () => {
  const registry = new ExtensionRegistry([
    { name: 'audit', onAdd: () => ({ ...success, data: { count: 1 } }) },
    { name: 'review', onAdd: () => ({ status: ExtensionStatus.Warn, reason: 'Check the title' }) },
    { name: 'guard', onAdd: () => ({ status: ExtensionStatus.Error, reason: 'Missing address' }) },
  ]);
  const messages = new MessageWriterService();

  new ExtensionMessageService(messages).writeExtensionResults(registry.dispatch(mockBubbleTrack()));

  assert.deepEqual(messages.toJSON(), {
    success: '[audit] Checked',
    warning: '[review] Check the title',
    error: '[guard] Missing address',
  });
});

test('a suggestion reaches the reporter once alongside its reason', () => {
  const registry = new ExtensionRegistry([{
    name: 'review',
    onAdd: () => ({ ...success, propose: 'Consider a shorter title.', data: { checked: true } }),
  }]);
  const messages = new ExtensionMessageService(new MessageWriterService());
  const results = registry.dispatch(mockBubbleTrack());

  assert.equal(messages.writeExtensionResults(results).render(), 'success: [review] Checked Consider a shorter title.');
});

test('a transfer keeps a proposal without requiring namespace data', () => {
  const reply = { status: ExtensionStatus.Warn, reason: 'Missing label.', propose: 'Add a label.' };
  const registry = new ExtensionRegistry([{ name: 'review', onMoveTo: () => reply }]);

  assert.deepEqual(registry.dispatch(mockMoveTo()).get('review'), reply);
});

test('dispatch rejects malformed suggestions before reporting them', () => {
  for (const propose of [null, false, {}, 1, '  ']) {
    const registry = new ExtensionRegistry([{ name: 'review', onAdd: () => ({ ...success, propose }) }]);
    assert.throws(() => registry.dispatch(mockBubbleTrack()), /review.*propose must be nonempty text/);
  }
});

test('replacing a handler after registration leaves the registered function intact', () => {
  const extension = { name: 'git', onAdd: () => success };
  const registry = new ExtensionRegistry([extension]);
  extension.onAdd = () => ({ status: 'error', reason: 'Replacement' });

  assert.deepEqual(registry.dispatch(mockBubbleTrack()).get('git'), success);
});

test('the registry captures the validator and runs it once for its namespace', () => {
  const calls = [];
  const extension = {
    name: 'audit',
    onAdd: () => ({ ...success, data: { count: 1 } }),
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
    onAdd() {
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
    { name: 'git', onAdd: observe },
    { name: 'audit', onAdd: observe },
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

test('moveTo exposes local ID pairs in move order', () => {
  const snapshot = snapshotOf(mockMoveTo());

  assert.deepEqual(snapshot.transfers, [{ sourceId: 2, targetId: 10 }, { sourceId: 5, targetId: 11 }]);
});

test('moveTo blocks writes to the proposed tracks and ID pairs', () => {
  const snapshot = snapshotOf(mockMoveTo());

  assert.throws(() => snapshot.source.bubbles.push(snapshot.target.bubbles[0]), TypeError);
  assert.throws(() => { snapshot.target.bubbles[0].title = 'Changed'; }, TypeError);
  assert.throws(() => snapshot.transfers.pop(), TypeError);
  assert.throws(() => { snapshot.transfers[0].targetId = 99; }, TypeError);
});

test('editing a reply during or after dispatch leaves the recorded result unchanged', () => {
  const reply = { status: ExtensionStatus.Warn, reason: 'Review order' };
  const registry = new ExtensionRegistry([
    { name: 'first', onAdd: () => reply },
    {
      name: 'second',
      onAdd() {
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
  const registry = new ExtensionRegistry([{ name: 'audit', onAdd: () => reply }]);

  const results = registry.dispatch(mockBubbleTrack());

  assert.deepEqual(results.get('audit'), success);
});

test('a thrown error stops dispatch before the next handler runs', () => {
  const registry = new ExtensionRegistry([
    { name: 'first', onAdd: () => success },
    { name: 'second', onAdd: () => { throw new Error('Conflict'); } },
    { name: 'last', onAdd: () => assert.fail('ran after a throw') },
  ]);

  assert.throws(() => registry.dispatch(mockBubbleTrack()), /Conflict/);
});

test('a failed mutation in a handler leaves the caller’s input unchanged', () => {
  const input = mockBubbleTrack();
  const registry = new ExtensionRegistry([{ name: 'audit', onAdd: context => context.track.bubbles.pop() }]);

  assert.throws(() => registry.dispatch(input), TypeError);
  assert.deepEqual(input, mockBubbleTrack());
});

test('dispatch rejects a missing result', () => {
  const registry = new ExtensionRegistry([{ name: 'git', onAdd: () => undefined }]);
  assert.throws(() => registry.dispatch(mockBubbleTrack()), /Invalid result from extension "git"/);
});

test('dispatch rejects asynchronous results', () => {
  const registry = new ExtensionRegistry([{ name: 'git', onAdd: async () => success }]);
  assert.throws(() => registry.dispatch(mockBubbleTrack()), /Invalid result from extension "git"/);
});

test('dispatch rejects an unknown status', () => {
  const reply = { status: 'unknown', reason: 'Bad status' };
  const registry = new ExtensionRegistry([{ name: 'git', onAdd: () => reply }]);
  assert.throws(() => registry.dispatch(mockBubbleTrack()), /expected success, warn or error/);
});

test('dispatch requires a nonempty reason', () => {
  for (const reply of [{ status: 'warn' }, { status: 'warn', reason: '  ' }]) {
    const registry = new ExtensionRegistry([{ name: 'git', onAdd: () => reply }]);
    assert.throws(() => registry.dispatch(mockBubbleTrack()), /missing reason/);
  }
});
