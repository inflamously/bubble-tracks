// Check what readers receive from each message writer.

import assert from 'node:assert/strict';
import test from 'node:test';
import { CommunicationService } from '../skills/bubble/scripts/lib/communication-service/index.js';

const INSERT_USAGE = 'insert at N <title> | insert at N ? [why]';

test('a fresh service returns an empty message without command metadata', () => {
  const service = new CommunicationService();

  assert.deepEqual(service.toJSON(), {});
});

test('an operation can report usage and a hint after an error without supplying a reason', () => {
  const service = new CommunicationService();
  service.writeError('Missing bubble position');
  service.writeUsage(INSERT_USAGE);
  service.writeHint('Provide the position after "at".');

  assert.deepEqual(JSON.parse(service.render('json')), {
    error: 'Missing bubble position',
    usage: INSERT_USAGE,
    hint: 'Provide the position after "at".',
  });
});

test('default text keeps the original order even after rendering JSON', () => {
  const service = new CommunicationService();
  service.writeWarning('Check the title');
  service.writeReason('The position changed');
  service.writeWarning('Check the links');
  service.render('json');

  assert.equal(service.render(), 'warning: Check the title\nreason: The position changed\nwarning: Check the links');
});

test('repeated warnings stay in one JSON string without losing the first warning', () => {
  const service = new CommunicationService();
  service.writeWarning('Check the title');
  service.writeWarning('Check the links');

  assert.equal(JSON.parse(service.render('json')).warning, 'Check the title\nCheck the links');
});

test('two service instances collect messages independently', () => {
  const first = new CommunicationService();
  const second = new CommunicationService();
  first.writeError('Missing title');
  second.writeSuccess('Added a bubble');

  assert.deepEqual(second.toJSON(), { success: 'Added a bubble' });
});

test('editing a returned message leaves later output unchanged', () => {
  const service = new CommunicationService();
  service.writeUsage(INSERT_USAGE);
  const message = service.toJSON();
  message.usage = 'changed';

  assert.equal(service.render('text'), `usage: ${INSERT_USAGE}`);
});
