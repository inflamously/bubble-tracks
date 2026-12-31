// skills/bubble/fallback.md teaches agents without Node to edit tracks by hand; keep it in step with the store code.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'node:url';
import * as lib from '../skills/bubble/scripts/lib/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const fallback = read('skills/bubble/fallback.md');
const model = read('src/lib/model.ts');
/** The old short words for a fog type: the CLI still reads them, and no skill text names them. */
const OLD_WORDS = ['kk', 'ku', 'uk', 'uu'];

/** Field names of `interface <name> { ... }` in src/lib/model.ts. */
function fields(name) {
  const body = new RegExp(`interface ${name} \\{([^}]*)\\}`).exec(model);
  assert.ok(body, `no interface ${name} in model.ts`);
  return [...body[1].matchAll(/^\s*(\w+)\??:/gm)].map((m) => m[1]);
}

/** Words that no code span in fallback.md starts with (`word` or `word <args>`). */
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const missing = (words) => words.filter((w) => !new RegExp(`\`${escape(w)}[\` ]`).test(fallback));

test('fallback.md names every Track and Bubble field', () => {
  assert.deepStrictEqual(missing([...fields('Track'), ...fields('Bubble')]), []);
});

test('fallback.md names every bubble state, fog mark and old fog type, and none of the old words', () => {
  const states = /type BubbleState = ([^;]+);/.exec(model)[1].match(/'(\w+)'/g).map((s) => s.slice(1, -1));
  assert.deepStrictEqual(missing([...states, ...lib.TYPES, ...lib.MARKS]), []); // the old types are data in old files: read by hand
  assert.deepStrictEqual(OLD_WORDS.filter((word) => !missing([word]).length), []); // they still work, unnamed
});

test('fallback.md covers every CLI command, by hand or as CLI-only', () => {
  const src = read('src/lib/cli/bubbles.ts') + read('src/lib/cli/tracks.ts');
  const aliases = ['status', 'rm', 'mv', 'type']; // type is the old name of next: it still works, unnamed
  const commands = [...src.matchAll(/case '(\w+)':/g)].map((m) => m[1]).filter((c) => !aliases.includes(c));
  commands.push('research', 'predict'); // their own modules, cli/research.ts and cli/predict.ts
  assert.ok(commands.length > 15, 'found too few commands — did the CLI move?');
  assert.deepStrictEqual(missing(commands), []);
});

test('the skill, fallback and adapters give agents the same title limits as the CLI', () => {
  for (const file of ['skills/bubble/SKILL.md', 'skills/bubble/fallback.md', 'adapters/agents-md.md', 'adapters/gemini/bubble.toml']) {
    assert.ok(read(file).includes(lib.TITLE_GUIDANCE), file);
  }
});

test('fallback.md layout matches the store', () => {
  assert.deepStrictEqual(missing([lib.TRACK_DIR + '/', 'current', lib.DEFAULT_NAME, 'track.json', '???']), []);
  const { track } = lib.ops.add({ bubbles: [] }, undefined, { fog: true });
  assert.deepStrictEqual(track.bubbles[0], { title: '???', state: 'fog', owner: null, id: 1 });
  lib.ops.setHandoff(track, 'x');
  assert.match(track.handoff.at, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC$/);
  assert.ok(fallback.includes('`YYYY-MM-DD HH:MM UTC`'));
});

test('fallback.md teaches abilities: folders, frontmatter, types, both commands', () => {
  const ability = read('src/lib/abilities.ts');
  const keys = /interface Ability \{([^}]*)\}/.exec(ability)[1].match(/^\s*(\w+):/gm).map((k) => k.trim().slice(0, -1));
  const frontmatter = keys.filter((k) => !['body', 'file'].includes(k)); // read from the file, not written in it
  assert.deepStrictEqual(frontmatter, ['name', 'description', 'type']);
  const dirs = [`${lib.TRACK_DIR}/${lib.ABILITY_DIR}/`, `~/${lib.TRACK_DIR}/${lib.ABILITY_DIR}/`];
  assert.deepStrictEqual(missing([...dirs, ...frontmatter, ...lib.ABILITY_TYPES, '---', 'abilities', 'bubble:<name>', '/bubble:<name>']), []);
});

test('fallback.md example is a valid track', () => {
  const json = /```json\n([\s\S]*?)```/.exec(fallback);
  assert.ok(json, 'no ```json example in fallback.md');
  const track = JSON.parse(json[1]);
  assert.ok(Array.isArray(track.bubbles));
  const ids = track.bubbles.map((b) => b.id);
  assert.strictEqual(new Set(ids).size, ids.length, 'duplicate ids');
  assert.ok(ids.every((id) => id < track.nextId), 'nextId must be above every id');
  for (const b of track.bubbles) assert.ok(['todo', 'fog', 'done'].includes(b.state), `stored state "${b.state}"`);
  assert.strictEqual(lib.render(track, { ascii: false }), 'Fix generation   S ●──❓──○ F   Reproduce the bug ‹ ❓ needs you › Patch the generator');
});

test('the skill and both adapters point to fallback.md', () => {
  assert.match(read('skills/bubble/SKILL.md'), /exit 127.*`fallback\.md`/);
  assert.match(read('adapters/agents-md.md'), /exit 127.*`fallback\.md`/);
  assert.match(read('adapters/gemini/bubble.toml'), /Node is missing.*`fallback\.md`/);
});

test('fallback.md teaches the owners as the store writes and reads them', () => {
  const field = fallback.split('\n').find((line) => line.startsWith('- `owner`:'));
  for (const owner of lib.OWNERS) assert.ok(field.includes('`' + owner + '`'), owner);

  const started = (ownership) => {
    const track = { ...(ownership && { ownership }), bubbles: [] };
    return lib.ops.add(track, 'Check counts').bubble.owner;
  };
  assert.deepStrictEqual([started('user'), started(undefined), started('hybrid')], ['user', 'agent', null]);
  assert.match(field, /`user` on a `user` track, `agent` on a track with no `ownership`, and `null` on a `hybrid` track/);

  const readOld = (ownership, state) => lib.readOldFields({ ownership, bubbles: [{ title: 'Check counts', state }] }).bubbles[0].owner;
  assert.deepStrictEqual([readOld('user', 'fog'), readOld('user', 'todo'), readOld('hybrid', 'todo')], [null, 'user', 'agent']);
  assert.match(field, /a fog has no owner, a planned bubble on a `user` track is the human's, and any other is yours/);
});

test('the fallback.md example gives every bubble its owner', () => {
  const track = JSON.parse(/```json\n([\s\S]*?)```/.exec(fallback)[1]);
  assert.deepStrictEqual(track.bubbles.map((bubble) => bubble.owner), ['agent', null, 'agent']);
});

test('no-Node review keeps pending decisions and leaves fork closure to the CLI', () => {
  const agreement = fallback.split('## Hybrid by hand')[1].split('\n## ')[0];
  assert.match(agreement, /open parts with their scope, pending decisions and evidence gaps into `handoff.note`/);
  assert.match(agreement, /Save the open question in `handoff.note`/);
  assert.match(agreement, /Preserve unrelated notes/);
  assert.match(agreement, /read-only review before completion for every owner/);
  assert.match(agreement, /Wait for explicit acceptance.*`bubble done` exception/);
  assert.match(agreement, /Once a bubble completes, never reuse its acceptance/);
  assert.match(agreement, /The next result needs fresh explicit acceptance/);
  assert.match(agreement, /record a pause in `handoff.note` and store a chosen approach as the next bubble's `owner`/);
  assert.match(agreement, /Leave all parents untouched until Node is available/);
  assert.match(agreement, /wait for explicit acceptance of that parent.*Repeat for each Hybrid ancestor/);
  const done = fallback.split('\n').find(line => line.startsWith('| `done` |'));
  assert.match(done, /Never finish a draft, fog or a bubble waiting on a fork/);
  assert.match(done, /leave `closed` unset.*treat the track as closed/);
  assert.match(done, /Never update a fork's parent by hand/);
});

test('SKILL.md, README and the AGENTS.md adapter teach abilities; the README example parses', () => {
  for (const f of ['skills/bubble/SKILL.md', 'README.md', 'adapters/agents-md.md']) {
    const text = read(f);
    for (const w of ['abilities', 'bubble:<name> [text]']) assert.ok(text.includes(w), `${f} doesn't mention ${w}`);
  }
  const example = /```markdown\n(---[\s\S]*?)```/.exec(read('README.md'));
  assert.ok(example, 'no ability example in README.md');
  const ability = lib.parseAbility(example[1], 'ready.md');
  assert.deepStrictEqual([ability.name, ability.type], ['ready', 'bubble']);
});
