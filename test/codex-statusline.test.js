// Exercise the shipped stdio provider across successive reads from one Codex session.
import { strict as assert } from 'node:assert';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../skills/bubble/scripts/cli/', import.meta.url));

test('Codex discovers the footer and rereads the requesting workspace', { timeout: 10000 }, async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'bubble-codex-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const workspace = path.join(root, 'project');
  const nested = path.join(workspace, 'src');
  mkdirSync(nested, { recursive: true });
  const command = (...args) => execFileSync(process.execPath, [path.join(cli, 'bubble.js'), ...args], { cwd: workspace });
  const provider = spawn(process.execPath, [path.join(cli, 'codex-statusline.js')], {
    env: { ...process.env, BUBBLES_ASCII: '0' },
  });
  t.after(() => provider.kill());
  const replies = createInterface({ input: provider.stdout })[Symbol.asyncIterator]();
  let id = 0;
  async function call(method, params = {}) {
    provider.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) + '\n');
    const reply = JSON.parse((await replies.next()).value);
    assert.equal(reply.id, id);
    assert.equal(reply.error, undefined);
    return reply.result;
  }

  assert.ok((await call('initialize')).capabilities.resources);
  provider.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
  const [tool] = (await call('tools/list')).tools;
  const [entry] = tool._meta['openai/ui'].entrypoints;
  assert.equal(entry.type, 'statusline');
  const uri = entry.resourceUri;
  assert.equal((await call('resources/list')).resources[0].uri, uri);

  async function read(cwd) {
    const _meta = { 'com.openai/codex-statusline-state': { thread: { workspace: { cwd } } } };
    const [content] = (await call('resources/read', { uri, _meta })).contents;
    return JSON.parse(content.text).children[0];
  }

  assert.equal(await read(nested), '');
  command('init', 'Demo track');
  const first = 'A current title longer than twenty characters';
  command('add', first);
  command('add', '?', 'Which file?');
  assert.equal(await read(nested), `Demo track   S ◐──❓ F   ◐ ${first}`);
  command('done');
  assert.equal(await read(nested), 'Demo track   S ●──❓ F   ❓ needs you');
  command('create', 'another', 'Other track');
  command('add', 'Final step');
  assert.equal(await read(nested), 'Other track   S ◐ F   ◐ Final step');
  command('done');
  assert.equal(await read(nested), 'Other track   S ● F   🔒 closed');
  assert.equal(await read(root), '');
  assert.equal(await read(undefined), '');
});
