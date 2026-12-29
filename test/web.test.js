// The demo site (src/site/) is TypeScript. This type-checks and bundles it like `npm run site` does, then
// checks that bubble-web, the CLI in a browser, prints exactly what the real CLI prints: every `bubble …`
// line of demo/story.md runs on both and the output and the disk are compared.
import test, { before } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { ROOT, browserOptions, checkSite, importTs } from '../build.mjs';
import { serializeTransfer } from '../skills/bubble/scripts/lib/journaler/transfer.js';

const CLI_DIR = path.join(ROOT, 'skills', 'bubble', 'scripts');

// In a hook, not at import time: a broken type check or bundle then fails each test by name instead of the whole file.
let bubbleWeb;
let story;
before(async () => {
  checkSite();
  bubbleWeb = await importTs('src/site/bubble-web/index.mts', { ...browserOptions, platform: 'neutral' });
  story = await importTs('src/site/build/story.mts');
});

test('the browser CLI prints what the real CLI prints, for every line of the demo story', () => {
  const { createMachine, words } = bubbleWeb;
  const { parseStory } = story;

  const commands = parseStory(fs.readFileSync(path.join(ROOT, 'demo', 'story.md'), 'utf8'))
    .flatMap((scene) => scene.steps)
    .filter((step) => step.kind === 'run' && step.line.startsWith('bubble '))
    .map((step) => words(step.line).slice(1));
  assert.ok(commands.length > 10, 'demo/story.md has no bubble commands');

  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bubbles-web-')));
  const web = createMachine({ cwd: '/home/demo/todo-app' });
  // Paths, the handoff minute and close times differ between the two machines; everything else must match.
  const norm = (s) =>
    s
      .split(dir)
      .join(web.cwd())
      .replace(/\\/g, '/')
      .replace(/\d{4}-\d\d-\d\d \d\d:\d\d UTC/g, '<at> UTC')
      .replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z/g, '<at>');
  for (const argv of commands) {
    const real = spawnSync(process.execPath, [path.join(CLI_DIR, 'cli', 'bubble.js'), ...argv], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_CODE_SESSION_ID: '', CODEX_THREAD_ID: '', BUBBLES_COLOR: '0', BUBBLES_ASCII: '', NO_COLOR: '', FORCE_COLOR: undefined },
    });
    const got = web.bubble(argv, { color: false });
    const text = (stream) => got.out.filter((o) => o.stream === stream).map((o) => o.text).join('');
    const line = `bubble ${argv.join(' ')}`;
    assert.strictEqual(norm(text('stdout')), norm(real.stdout), line);
    assert.strictEqual(norm(text('stderr')), norm(real.stderr), line);
    assert.strictEqual(got.code, real.status, line);
  }
  // And the disk ends up the same: every track file, byte for byte (but the handoff minute and close times).
  const realDir = path.join(dir, '.bubble-tracks');
  const webDir = web.path.join(web.cwd(), '.bubble-tracks');
  assert.deepStrictEqual(web.fs.readdirSync(webDir), fs.readdirSync(realDir).sort());
  for (const f of fs.readdirSync(realDir)) {
    if (f === '.private') {
      assert.deepStrictEqual(web.fs.readdirSync(web.path.join(webDir, f)), []);
      assert.deepStrictEqual(fs.readdirSync(path.join(realDir, f)), []);
      continue;
    }
    assert.strictEqual(norm(web.fs.readFileSync(web.path.join(webDir, f))), norm(fs.readFileSync(path.join(realDir, f), 'utf8')), f);
  }
});

test('the browser CLI checks its own filesystem before requesting a Git UUID', () => {
  const web = bubbleWeb.createMachine();
  assert.strictEqual(web.bubble(['init', 'Demo']).code, 0);
  assert.strictEqual(web.bubble(['add', 'Try identity']).code, 0);
  const refused = web.bubble(['git', 'enable']);
  assert.strictEqual(refused.code, 1);
  assert.match(refused.out[0].text, /needs a Git working tree/);
  web.fs.mkdirSync('.git');
  assert.strictEqual(web.bubble(['git', 'enable']).code, 0);
  const track = JSON.parse(web.fs.readFileSync('.bubble-tracks/track.json'));
  assert.match(track.extensions.git.bubbles[track.bubbles[0].id].uuid, /^[a-f0-9-]{36}$/);
});

test('the demo leaves Git drafts intact when it cannot check out a branch', () => {
  const web = bubbleWeb.createMachine();
  web.fs.mkdirSync('.git');
  for (const command of [['create', 'shipping', '--draft'], ['add', 'Print label'], ['git', 'enable']]) {
    assert.strictEqual(web.bubble(command).code, 0);
  }
  const draft = web.fs.readFileSync('.bubble-tracks/shipping.json');
  const result = web.bubble(['approve']);
  assert.strictEqual(result.code, 1);
  assert.match(result.out[0].text, /browser demo cannot run Git/);
  assert.strictEqual(web.fs.readFileSync('.bubble-tracks/shipping.json'), draft);
});

test('the demo can preserve UUIDs by enabling Git after a paused move', () => {
  const web = bubbleWeb.createMachine();
  web.fs.mkdirSync('.git');
  const read = name => JSON.parse(web.fs.readFileSync(`.bubble-tracks/${name}.json`));
  for (const command of [['create', 'plain'], ['init', 'Demo'], ['git', 'enable'], ['add', 'Check label']]) {
    assert.strictEqual(web.bubble(command).code, 0);
  }
  const move = ['move', '1', '--to', 'plain'];
  const source = read('track');
  const paused = web.bubble(move);
  assert.strictEqual(paused.code, 1);
  assert.match(paused.out[0].text, /Move paused.*bubble git enable.*--force/);
  assert.deepStrictEqual(read('track'), source);
  assert.deepStrictEqual(read('plain').bubbles, []);

  for (const command of [['switch', 'plain'], ['git', 'enable'], ['switch', 'track'], move]) {
    assert.strictEqual(web.bubble(command).code, 0);
  }
  assert.strictEqual(read('plain').extensions.git.bubbles[1].uuid, source.extensions.git.bubbles[1].uuid);
});

test('the demo reports a forced Git transfer warning once and keeps it out of the next command', () => {
  const web = bubbleWeb.createMachine();
  web.fs.mkdirSync('.git');
  for (const command of [['create', 'plain'], ['init', 'Demo'], ['git', 'enable'], ['add', 'Check label']]) {
    assert.strictEqual(web.bubble(command).code, 0);
  }

  const moved = web.bubble(['move', '1', '--to', 'plain', '--force']);
  assert.strictEqual(moved.code, 0);
  const warnings = moved.out.flatMap(line => line.text.split('\n')).filter(line => line.startsWith('warning:'));
  assert.deepStrictEqual(warnings, ['warning: [git] Git is disabled on the destination track. Moved bubbles lose their UUIDs.']);
  const next = web.bubble(['add', 'Print label']);
  assert.match(next.out[0].text, /success: \[git\] Checked track data/);
  assert.ok(next.out.every(line => !line.text.includes('warning:')));
});

test('the demo accepts a Node journal with a UTF-8 title and a checksum above 0x7fffffff', () => {
  const web = bubbleWeb.createMachine();
  const empty = { bubbles: [] };
  const full = { bubbles: [{ id: 1, title: 'Send Café 📦', state: 'todo', owner: 'agent' }], nextId: 2 };
  const source = { name: 'track', before: JSON.stringify(full), after: empty };
  const target = { name: 'other', before: JSON.stringify(empty), after: full };
  const journal = serializeTransfer({ source, target });
  assert.strictEqual(JSON.parse(journal).checksum, 'ecd9f0d4');
  web.fs.mkdirSync('.bubble-tracks/.private', { recursive: true });
  web.fs.writeFileSync('.bubble-tracks/track.json', source.before);
  web.fs.writeFileSync('.bubble-tracks/other.json', target.before);
  web.fs.writeFileSync('.bubble-tracks/.private/transfer.json', journal);

  const result = web.bubble(['show']);
  assert.strictEqual(result.code, 0);
  assert.match(result.out[0].text, /recovered interrupted move/);
  assert.deepStrictEqual(JSON.parse(web.fs.readFileSync('.bubble-tracks/other.json')), full);
});

test('the browser CLI finishes a move interrupted after the destination save', () => {
  const web = bubbleWeb.createMachine();
  web.fs.mkdirSync('.git');
  for (const command of [['create', 'other'], ['init', 'Demo'], ['git', 'enable'], ['add', 'Print label']]) {
    assert.strictEqual(web.bubble(command).code, 0);
  }
  const rename = web.fs.renameSync;
  web.fs.renameSync = (from, to) => {
    rename(from, to);
    if (to.endsWith('/other.json')) throw new Error('interrupted');
  };
  const interrupted = web.bubble(['move', '1', '--to', 'other', '--force']);
  assert.strictEqual(interrupted.code, 1);
  assert.deepStrictEqual(interrupted.out.map(line => line.stream), ['stderr']);
  assert.match(interrupted.out[0].text, /interrupted/);
  web.fs.renameSync = rename;

  const recovered = web.bubble(['show']);
  assert.strictEqual(recovered.code, 0);
  assert.match(recovered.out[0].text, /recovered interrupted move/);
  const titles = name => JSON.parse(web.fs.readFileSync(`.bubble-tracks/${name}.json`)).bubbles.map(b => b.title);
  assert.deepStrictEqual([titles('track'), titles('other')], [[], ['Print label']]);
});

test('parseStory: scenes with captions, commands and notes', () => {
  const { parseStory } = story;
  const scenes = parseStory('# Demo\n\nintro\n\n## 1. Sketch\n\n> human: plan `it`\n\n```\nbubble add A\nls\n```\n\nA note\nthat wraps.\n');
  assert.deepStrictEqual(scenes, [
    {
      title: 'Sketch',
      notes: ['A note that wraps.'],
      steps: [
        { kind: 'say', who: 'human', text: 'plan it' },
        { kind: 'run', line: 'bubble add A' },
        { kind: 'run', line: 'ls' },
      ],
    },
  ]);
});

test('words: split a command line like a shell', () => {
  const { words } = bubbleWeb;
  assert.deepStrictEqual(words(`bubble diverge 3 web-ui "Web UI"`), ['bubble', 'diverge', '3', 'web-ui', 'Web UI']);
  assert.deepStrictEqual(words(`  add  'it''s'  ""  `), ['add', 'its', '']);
  assert.throws(() => words('add "open'), /unterminated quote/);
});

test('posix path: the calls the CLI makes', () => {
  const { path: p } = bubbleWeb.createMachine({ cwd: '/home/demo/x' });
  assert.strictEqual(p.resolve('q'), '/home/demo/x/q');
  assert.strictEqual(p.resolve('x', '/y', 'z'), '/y/z');
  assert.strictEqual(p.relative('/a/b/c', '/a/d'), '../../d');
  assert.strictEqual(p.relative('/a/.bubble-tracks/x.json', '/a/.bubble-tracks/y.json'), '../y.json');
  assert.strictEqual(p.dirname('/a/b.json'), '/a');
  assert.strictEqual(p.basename('/a/b.json', '.json'), 'b');
  assert.strictEqual(p.join('/a', '..', 'b', './c'), '/b/c');
});
