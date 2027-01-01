import test, { describe, it } from 'node:test';
import assert from 'node:assert';
import * as lib from '../../skills/bubble/scripts/lib/index.js';

describe('hint: add, overwrite and drop', () => {
  function trackWithHints(...hints) {
    const bubble = { title: 'A b', state: 'done' };
    if (hints.length) bubble.hints = hints;
    return { title: 'T', bubbles: [bubble] };
  }

  it('rejects empty input', () => {
    const t = trackWithHints();
    assert.throws(() => lib.ops.hint(t, '1', ''), /hint needs text/);
    assert.ok(!('hints' in t.bubbles[0]));
  });

  it('adds the first hint to a bubble with no hints field', () => {
    const t = trackWithHints();
    assert.strictEqual(lib.ops.hint(t, '1', 'one'), 'hint 1 on "A b": one');
    assert.deepStrictEqual(t.bubbles[0].hints, ['one']);
  });

  it('appends a second hint without replacing the first', () => {
    const t = trackWithHints('uno');
    assert.strictEqual(lib.ops.hint(t, '1', 'two'), 'hint 2 on "A b": two');
    assert.deepStrictEqual(t.bubbles[0].hints, ['uno', 'two']);
  });

  it('accepts a third hint', () => {
    const t = trackWithHints('uno', 'two');
    assert.strictEqual(lib.ops.hint(t, '1', 'three'), 'hint 3 on "A b": three');
    assert.deepStrictEqual(t.bubbles[0].hints, ['uno', 'two', 'three']);
  });

  it('lists all three hints when rejecting a fourth even with force', () => {
    const t = trackWithHints('uno', 'two', 'three');
    assert.throws(
      () => lib.ops.hint(t, '1', 'four', { force: true }),
      /"A b" has 3 hints, 3 at most — .*\n    1  uno\n    2  two\n    3  three$/,
    );
    assert.deepStrictEqual(t.bubbles[0].hints, ['uno', 'two', 'three']);
  });

  it('refuses to overwrite a hint without force', () => {
    const t = trackWithHints('one');
    assert.throws(
      () => lib.ops.hint(t, '1', '1 uno'),
      /^Error: that overwrites hint 1 on "A b": one — confirm with the human, then re-run with --force, or add a hint instead: hint N <text>$/,
    );
    assert.deepStrictEqual(t.bubbles[0].hints, ['one']);
  });

  it('overwrites a hint with force even below the limit', () => {
    const t = trackWithHints('one');
    assert.strictEqual(lib.ops.hint(t, '1', '1 uno', { force: true }), 'hint 1 on "A b": "one" → "uno"');
    assert.deepStrictEqual(t.bubbles[0].hints, ['uno']);
  });

  it('treats a leading number as a hint position and rejects a missing target', () => {
    const t = trackWithHints('uno');
    assert.throws(
      () => lib.ops.hint(t, '1', '2 files at most', { force: true }),
      /no hint 2 on "A b" — .*a new hint can't start with a number/,
    );
    assert.deepStrictEqual(t.bubbles[0].hints, ['uno']);
  });

  it('rejects a hint position without replacement text', () => {
    const t = trackWithHints('uno');
    assert.throws(() => lib.ops.hint(t, '1', '1', { force: true }), /hint 1 needs text/);
    assert.deepStrictEqual(t.bubbles[0].hints, ['uno']);
  });

  it('refuses to drop a single hint without force', () => {
    const t = trackWithHints('uno', 'two', 'three');
    assert.throws(
      () => lib.ops.hint(t, '1', '2 -'),
      /^Error: that drops hint 2 on "A b": two — confirm with the human, then re-run with --force$/,
    );
    assert.deepStrictEqual(t.bubbles[0].hints, ['uno', 'two', 'three']);
  });

  it('drops only the selected hint with force', () => {
    const t = trackWithHints('uno', 'two', 'three');
    assert.strictEqual(lib.ops.hint(t, '1', '2 -', { force: true }), 'dropped hint 2 on "A b": two');
    assert.deepStrictEqual(t.bubbles[0].hints, ['uno', 'three']);
  });

  it('reports that there are no hints to drop on an empty bubble', () => {
    const t = trackWithHints();
    assert.strictEqual(lib.ops.hint(t, '1', '-'), 'no hints on "A b" to drop');
    assert.ok(!('hints' in t.bubbles[0]));
  });

  it('lists the hints and refuses to drop them all without force', () => {
    const t = trackWithHints('uno', 'three');
    assert.throws(
      () => lib.ops.hint(t, '1', '-'),
      /that drops 2 hints on "A b" — confirm with the human, then re-run with --force\n    1  uno\n    2  three$/,
    );
    assert.deepStrictEqual(t.bubbles[0].hints, ['uno', 'three']);
  });

  it('removes the hints field when dropping all hints with force', () => {
    const t = trackWithHints('uno', 'three');
    assert.strictEqual(lib.ops.hint(t, '1', '-', { force: true }), 'dropped 2 hints on "A b"');
    assert.ok(!('hints' in t.bubbles[0]));
  });
});