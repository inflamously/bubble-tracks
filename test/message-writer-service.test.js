// Check what readers receive from each message writer.

import assert from 'node:assert/strict';
import test from 'node:test';
import { parseArgs } from '../skills/bubble/scripts/lib/cli/args.js';
import { applyExtensionData, ExtensionStatus } from '../skills/bubble/scripts/lib/extensions/index.js';
import { MessageWriterService } from '../skills/bubble/scripts/lib/message-protocol/index.js';
import { resolveBubble } from '../skills/bubble/scripts/lib/model.js';

const INSERT_USAGE = 'insert at N <title> | insert at N ? [why]';

test('throwError stops the operation with the exact message supplied', () => {
  const message = 'Cannot drop hints\n    1  Keep this note';
  assert.throws(() => MessageWriterService.throwError(message), { name: 'Error', message });
});

test('bubble lookup reports why no bubble is active through the writer', t => {
  const failure = t.mock.method(MessageWriterService, 'throwError');
  const done = { title: 'Parse CSV rows', state: 'done' };
  assert.throws(() => resolveBubble({ bubbles: [] }), { message: 'the track is empty — nothing active' });
  assert.throws(() => resolveBubble({ bubbles: [done] }), { message: 'all bubbles are done — nothing active' });
  assert.equal(failure.mock.callCount(), 2);
});

test('the CLI sends the translated option error to the writer', t => {
  const failure = t.mock.method(MessageWriterService, 'throwError');
  const message = '--to needs a track name';
  assert.throws(() => parseArgs(['move', '1', '--to']), { message });
  assert.deepEqual(failure.mock.calls.map(call => call.arguments), [[message]]);
});

test('an extension rejection reaches the writer with its name, reason and proposal', t => {
  const failure = t.mock.method(MessageWriterService, 'throwError');
  const result = { status: ExtensionStatus.Error, reason: 'Missing title.', propose: 'Rename the bubble.' };
  const message = '[review] Missing title. Rename the bubble.';
  assert.throws(() => applyExtensionData({ bubbles: [] }, new Map([['review', result]])), { message });
  assert.deepEqual(failure.mock.calls.map(call => call.arguments), [[message]]);
});

test('a fresh service returns an empty message without command metadata', () => {
  const service = new MessageWriterService();

  assert.deepEqual(service.toJSON(), {});
});

test('an operation can report usage and a hint after an error without supplying a reason', () => {
  const service = new MessageWriterService();
  service.writeError('Missing bubble position')
    .writeUsage(INSERT_USAGE)
    .writeHint('Provide the position after "at".');

  assert.deepEqual(JSON.parse(service.render('json')), {
    error: 'Missing bubble position',
    usage: INSERT_USAGE,
    hint: 'Provide the position after "at".',
  });
});

test('default text keeps the original order even after rendering JSON', () => {
  const service = new MessageWriterService();
  service.writeWarning('Check the title');
  service.writeReason('The position changed');
  service.writeWarning('Check the links');
  service.render('json');

  assert.equal(service.render(), 'warning: Check the title\nreason: The position changed\nwarning: Check the links');
});

test('repeated warnings stay in one JSON string without losing the first warning', () => {
  const service = new MessageWriterService();
  service.writeWarning('Check the title');
  service.writeWarning('Check the links');

  assert.equal(JSON.parse(service.render('json')).warning, 'Check the title\nCheck the links');
});

test('two service instances collect messages independently', () => {
  const first = new MessageWriterService();
  const second = new MessageWriterService();
  first.writeError('Missing title');
  second.writeSuccess('Added a bubble');

  assert.deepEqual(second.toJSON(), { success: 'Added a bubble' });
});

test('editing a returned message leaves later output unchanged', () => {
  const service = new MessageWriterService();
  service.writeUsage(INSERT_USAGE);
  const message = service.toJSON();
  message.usage = 'changed';

  assert.equal(service.render('text'), `usage: ${INSERT_USAGE}`);
});
