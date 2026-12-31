// Project upgrades through the installer, starting with the files older CLIs left on disk.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as lib from '../skills/bubble/scripts/lib/index.js';
import { migrateProjectTracks } from '../skills/bubble/scripts/lib/tracks/migrate.js';

const installer = fileURLToPath(new URL('../install.js', import.meta.url));
const bubble = { title: 'Print label', state: 'todo' };
const uuid = '550e8400-e29b-41d4-a716-446655440000';

function project(t, tracks) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bubble-upgrade-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, '.bubble-tracks');
  fs.mkdirSync(dir);
  const file = name => path.join(dir, name + '.json');
  const read = name => JSON.parse(fs.readFileSync(file(name), 'utf8'));
  for (const [name, track] of Object.entries(tracks)) {
    fs.writeFileSync(file(name), JSON.stringify(track));
  }
  function run(...args) {
    return spawnSync(process.execPath, [installer, 'agents-md', ...args], {
      cwd: root, env: { ...process.env, HOME: root, USERPROFILE: root }, encoding: 'utf8',
    });
  }
  function install(...args) {
    const result = run(...args);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  }
  return { root, dir, file, read, run, install };
}

test('dry run lists only pending changes without a lock, backup or installed files', t => {
  const legacy = { git: true, bubbles: [{ ...bubble, uuid }] };
  const current = { nextId: 2, bubbles: [{ ...bubble, id: 1 }] };
  const { root, dir, file, install } = project(t, { legacy, current });
  const output = install('--dry-run');
  assert.match(output, /would migrate .*legacy\.json/);
  assert.doesNotMatch(output, /current\.json/);
  assert.deepEqual(fs.readdirSync(root), ['.bubble-tracks']);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['current.json', 'legacy.json']);
  assert.equal(fs.readFileSync(file('legacy'), 'utf8'), JSON.stringify(legacy));
});

test('plain tracks reserve linked IDs and supply both IDs to a transfer', t => {
  const linked = { ...bubble, id: 8, fork: 'child.json', sides: ['side.json'] };
  const parent = { track: 'track.json', bubble: 8, title: bubble.title };
  const source = { nextId: 2, bubbles: [bubble, linked, { title: '???', state: 'fog', type: 'unknown-known' }] };
  const child = { parent, bubbles: [bubble], nextId: 15, draft: true };
  const { dir, file, read, install } = project(t, { track: source, child });
  fs.writeFileSync(path.join(dir, 'current'), 'child\n');
  fs.mkdirSync(path.join(dir, '..', '.git'));

  install();

  const numbered = read('track');
  assert.deepEqual(numbered, { nextId: 11, bubbles: [{ ...bubble, id: 9 }, linked, { ...source.bubbles[2], id: 10 }] });
  assert.deepEqual(read('child'), { ...child, bubbles: [{ ...bubble, id: 15 }], nextId: 16 });
  assert.deepEqual(lib.ops.moveTo(numbered, 1, read('child'), 'child').transfers, [{ sourceId: 9, targetId: 16 }]);
  assert.equal(fs.readFileSync(file('track') + '.bak', 'utf8'), JSON.stringify(source));
  assert.equal(fs.readFileSync(path.join(dir, 'current'), 'utf8'), 'child\n');
});

test('reinstall leaves generated Git identities, unrelated data and the first backup untouched', t => {
  const labels = { colors: ['red', 'green'] };
  const legacy = { git: true, extensions: { labels }, bubbles: [{ ...bubble, id: 4, uuid }, bubble] };
  const { file, read, install } = project(t, { legacy });
  install();
  const track = read('legacy');
  const generated = track.extensions.git.bubbles[5].uuid;
  assert.match(generated, /^[a-f0-9-]{36}$/);
  assert.deepEqual(track, {
    bubbles: [{ ...bubble, id: 4 }, { ...bubble, id: 5 }], nextId: 6,
    extensions: { labels, git: { bubbles: { 4: { uuid }, 5: { uuid: generated } } } },
  });
  const original = fs.readFileSync(file('legacy'), 'utf8');
  fs.utimesSync(file('legacy'), 100, 100);
  assert.doesNotMatch(install(), /migrat/);
  assert.equal(fs.statSync(file('legacy')).mtimeMs, 100000);
  assert.equal(fs.readFileSync(file('legacy'), 'utf8'), original);
  assert.equal(fs.readFileSync(file('legacy') + '.bak', 'utf8'), JSON.stringify(legacy));
});

test('a stale counter alone is repaired without renumbering a Git track', t => {
  const indexed = { bubbles: [{ ...bubble, id: 8 }], nextId: 3, extensions: { git: { bubbles: { 8: { uuid } } } } };
  const { read, install } = project(t, { indexed });
  install();
  assert.deepEqual(read('indexed'), { ...indexed, nextId: 9 });
});

test('current, empty and closed tracks keep their exact contents', t => {
  const tracks = {
    current: { bubbles: [{ ...bubble, id: 2 }], nextId: 15 },
    empty: { bubbles: [] },
    archived: { closed: { at: '2026-01-01' }, bubbles: [bubble] },
  };
  const { dir, file, install } = project(t, tracks);
  assert.doesNotMatch(install(), /migrat/);
  assert.equal(fs.existsSync(path.join(dir, '.private')), false);
  for (const [name, track] of Object.entries(tracks)) {
    assert.equal(fs.readFileSync(file(name), 'utf8'), JSON.stringify(track));
    assert.equal(fs.existsSync(file(name) + '.bak'), false);
  }
});

test('user installation and a nested project leave the surrounding project alone', t => {
  const { dir, file, install } = project(t, { track: { bubbles: [bubble] } });
  install('--user');
  install('--project', 'nested');
  assert.equal(fs.readFileSync(file('track'), 'utf8'), JSON.stringify({ bubbles: [bubble] }));
  assert.deepEqual(fs.readdirSync(dir), ['track.json']);
});

test('a duplicate ID stops the entire migration before backups or adapter writes', t => {
  const duplicate = { ...bubble, id: 2 };
  const { root, file, read, run } = project(t, { first: { bubbles: [bubble] }, last: { bubbles: [duplicate, duplicate] } });
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /cannot migrate .*last\.json.*duplicate bubble ID 2/);
  assert.deepEqual(read('first'), { bubbles: [bubble] });
  assert.equal(fs.existsSync(file('first') + '.bak'), false);
  assert.deepEqual(fs.readdirSync(root), ['.bubble-tracks']);
});

test('conflicting inline and indexed Git identities require a decision before migration', t => {
  const mixed = {
    git: true, bubbles: [{ ...bubble, id: 1, uuid }],
    extensions: { git: { bubbles: { 1: { uuid: 'different' } } } },
  };
  const { run, read } = project(t, { mixed });
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Conflicting Git UUIDs for bubble ID 1/);
  assert.deepEqual(read('mixed'), mixed);
});

test('an invalid counter cannot supply a negative or unsafe ID', t => {
  const { root, file } = project(t, {});
  for (const nextId of [-5, Number.MAX_SAFE_INTEGER]) {
    const text = JSON.stringify({ bubbles: [bubble], nextId });
    fs.writeFileSync(file('track'), text);
    assert.throws(() => migrateProjectTracks(root, false), /invalid nextId|no safe bubble IDs left/);
    assert.equal(fs.readFileSync(file('track'), 'utf8'), text);
  }
});

test('if the second write fails, the first track returns to its exact original text', t => {
  const legacy = { git: true, bubbles: [{ ...bubble, uuid }] };
  const { root, dir, file } = project(t, { first: legacy, last: legacy });
  // A directory in place of the second temp file keeps the backup writable.
  fs.mkdirSync(`${file('last')}.${process.pid}.tmp`);
  assert.throws(() => migrateProjectTracks(root, false), /last\.json/);
  for (const name of ['first', 'last']) {
    assert.equal(fs.readFileSync(file(name), 'utf8'), JSON.stringify(legacy));
    assert.equal(fs.readFileSync(file(name) + '.bak', 'utf8'), JSON.stringify(legacy));
  }
  assert.deepEqual(fs.readdirSync(path.join(dir, '.private')), []);
});

test('setup leaves pending transfer recovery to the CLI', t => {
  const { dir, read, run } = project(t, { track: { bubbles: [bubble] } });
  fs.mkdirSync(path.join(dir, '.private'));
  const journal = path.join(dir, '.private', 'transfer.json');
  fs.writeFileSync(journal, '{}');
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /a transfer is pending/);
  assert.equal(fs.readFileSync(journal, 'utf8'), '{}');
  assert.deepEqual(read('track'), { bubbles: [bubble] });
});
