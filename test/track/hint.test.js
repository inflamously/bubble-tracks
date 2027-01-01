// The CSV parser is first on the track but has ID 3, as it would after an insertion.

import { describe, it } from 'node:test';
import assert from 'node:assert';
import * as lib from '../../skills/bubble/scripts/lib/index.js';
import csvImport from './fixtures/csv-import.json' with { type: 'json' };

describe('hint: add, overwrite and drop', () => {
  const splitOnCommas = 'Split rows on commas';
  const quotedCommas = 'Keep commas inside quotes';
  const skipBlankRows = 'Skip blank rows';
  const lineNumbers = 'Preserve source line numbers';

  function trackWithHints(...hints) {
    const track = structuredClone(csvImport);
    if (hints.length) track.bubbles[0].hints = hints;
    return track;
  }

  it('rejects empty input', () => {
    const t = trackWithHints();
    assert.throws(() => lib.ops.hint(t, '1', ''), /hint needs text/);
    assert.ok(!('hints' in t.bubbles[0]));
  });

  it('adds the first hint to a bubble with no hints field', () => {
    const t = trackWithHints();
    assert.strictEqual(lib.ops.hint(t, '1', splitOnCommas), `hint 1 on "Parse CSV rows": ${splitOnCommas}`);
    assert.deepStrictEqual(t.bubbles[0].hints, [splitOnCommas]);
  });

  it('appends a second hint without replacing the first', () => {
    const t = trackWithHints(quotedCommas);
    assert.strictEqual(lib.ops.hint(t, '1', skipBlankRows), `hint 2 on "Parse CSV rows": ${skipBlankRows}`);
    assert.deepStrictEqual(t.bubbles[0].hints, [quotedCommas, skipBlankRows]);
  });

  it('accepts a third hint', () => {
    const t = trackWithHints(quotedCommas, skipBlankRows);
    assert.strictEqual(lib.ops.hint(t, '1', lineNumbers), `hint 3 on "Parse CSV rows": ${lineNumbers}`);
    assert.deepStrictEqual(t.bubbles[0].hints, [quotedCommas, skipBlankRows, lineNumbers]);
  });

  it('lists all three hints when rejecting a fourth even with force', () => {
    const t = trackWithHints(quotedCommas, skipBlankRows, lineNumbers);
    assert.throws(
      () => lib.ops.hint(t, '1', 'Accept Windows line endings', { force: true }),
      /"Parse CSV rows" has 3 hints, 3 at most — .*\n    1  Keep commas inside quotes\n    2  Skip blank rows\n    3  Preserve source line numbers$/,
    );
    assert.deepStrictEqual(t.bubbles[0].hints, [quotedCommas, skipBlankRows, lineNumbers]);
  });

  it('refuses to overwrite a hint without force', () => {
    const t = trackWithHints(splitOnCommas);
    assert.throws(
      () => lib.ops.hint(t, '1', `1 ${quotedCommas}`),
      /^Error: that overwrites hint 1 on "Parse CSV rows": Split rows on commas — confirm with the human, then re-run with --force, or add a hint instead: hint N <text>$/,
    );
    assert.deepStrictEqual(t.bubbles[0].hints, [splitOnCommas]);
  });

  it('overwrites a hint with force even below the limit', () => {
    const t = trackWithHints(splitOnCommas);
    assert.strictEqual(
      lib.ops.hint(t, '1', `1 ${quotedCommas}`, { force: true }),
      `hint 1 on "Parse CSV rows": "${splitOnCommas}" → "${quotedCommas}"`,
    );
    assert.deepStrictEqual(t.bubbles[0].hints, [quotedCommas]);
  });

  it('keeps multiline replacement text together in the selected hint', () => {
    const t = trackWithHints(splitOnCommas, skipBlankRows);
    const replacement = `${quotedCommas}\nKeep line breaks inside quotes`;
    lib.ops.hint(t, '1', `1 ${replacement}`, { force: true });
    assert.deepStrictEqual(t.bubbles[0].hints, [replacement, skipBlankRows]);
  });

  it('treats a leading number as a hint position and rejects a missing target', () => {
    const t = trackWithHints(quotedCommas);
    assert.throws(
      () => lib.ops.hint(t, '1', '2 header rows are allowed', { force: true }),
      /no hint 2 on "Parse CSV rows" — .*a new hint can't start with a number/,
    );
    assert.deepStrictEqual(t.bubbles[0].hints, [quotedCommas]);
  });

  it('rejects a hint position without replacement text', () => {
    const t = trackWithHints(quotedCommas);
    assert.throws(() => lib.ops.hint(t, '1', '1', { force: true }), /hint 1 needs text/);
    assert.deepStrictEqual(t.bubbles[0].hints, [quotedCommas]);
  });

  it('refuses to drop a single hint without force', () => {
    const t = trackWithHints(quotedCommas, skipBlankRows, lineNumbers);
    assert.throws(
      () => lib.ops.hint(t, '1', '2 -'),
      /^Error: that drops hint 2 on "Parse CSV rows": Skip blank rows — confirm with the human, then re-run with --force$/,
    );
    assert.deepStrictEqual(t.bubbles[0].hints, [quotedCommas, skipBlankRows, lineNumbers]);
  });

  it('drops only the selected hint with force', () => {
    const t = trackWithHints(quotedCommas, skipBlankRows, lineNumbers);
    assert.strictEqual(
      lib.ops.hint(t, '1', '2 -', { force: true }),
      `dropped hint 2 on "Parse CSV rows": ${skipBlankRows}`,
    );
    assert.deepStrictEqual(t.bubbles[0].hints, [quotedCommas, lineNumbers]);
  });

  it('reports that there are no hints to drop on an empty bubble', () => {
    const t = trackWithHints();
    assert.strictEqual(lib.ops.hint(t, '1', '-'), 'no hints on "Parse CSV rows" to drop');
    assert.ok(!('hints' in t.bubbles[0]));
  });

  it('lists the hints and refuses to drop them all without force', () => {
    const t = trackWithHints(quotedCommas, lineNumbers);
    assert.throws(
      () => lib.ops.hint(t, '1', '-'),
      /that drops 2 hints on "Parse CSV rows" — confirm with the human, then re-run with --force\n    1  Keep commas inside quotes\n    2  Preserve source line numbers$/,
    );
    assert.deepStrictEqual(t.bubbles[0].hints, [quotedCommas, lineNumbers]);
  });

  it('removes the hints field when dropping all hints with force', () => {
    const t = trackWithHints(quotedCommas, lineNumbers);
    assert.strictEqual(lib.ops.hint(t, '1', '-', { force: true }), 'dropped 2 hints on "Parse CSV rows"');
    assert.ok(!('hints' in t.bubbles[0]));
    assert.deepStrictEqual(t.bubbles[1].hints, ['Reject titles containing only whitespace']);
  });
});
