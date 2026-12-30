// A real Git checkout and CLI per test, isolated from the caller's repository and configuration.

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../../skills/bubble/scripts/cli/bubble.js', import.meta.url));

function isolatedGitEnv(home) {
  // A test launched from a Git hook can inherit the caller's repository and index.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  return { ...env, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: home, GIT_CONFIG_NOSYSTEM: '1' };
}

export function createGitRepo(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bubble-branches-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const env = isolatedGitEnv(home);
  const dir = path.join(home, 'shipping project');
  fs.mkdirSync(dir);

  function git(...args) {
    return execFileSync('git', args, { cwd: dir, env, encoding: 'utf8' }).trimEnd();
  }

  function runBubble(...args) {
    return spawnSync(process.execPath, [cli, '--dir', dir, ...args], { cwd: home, env, encoding: 'utf8' });
  }

  function bubble(...args) {
    const result = runBubble(...args);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  }

  function readTrack(name = 'shipping') {
    const file = path.join(dir, '.bubble-tracks', name + '.json');
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }

  git('init', '--quiet', '--initial-branch=release');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  // Keep the plan out of Git status so only the edits under test make the checkout dirty.
  fs.writeFileSync(path.join(dir, '.gitignore'), '.bubble-tracks/\n');
  const labelsFile = path.join(dir, 'labels.txt');
  fs.writeFileSync(labelsFile, 'Standard\n');
  git('add', '.gitignore', 'labels.txt');
  git('commit', '-qm', 'Starting point');
  const startingCommit = git('rev-parse', 'HEAD');

  return { dir, git, bubble, runBubble, readTrack, labelsFile, startingCommit, env, cli };
}

export function createRepoWithDraft(t) {
  const repo = createGitRepo(t);
  repo.bubble('create', 'shipping', '--draft');
  repo.bubble('add', 'Print label');
  return repo;
}

export function approveGitDraft(repo) {
  repo.bubble('git', 'enable');
  repo.bubble('approve');
}
