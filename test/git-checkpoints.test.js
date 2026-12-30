// Follow a checkpoint from the accepted files through Git, storage and interrupted saves.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { approveGitDraft, createRepoWithDraft } from './support/git-repo.js';

function checkout(t) {
  const repo = createRepoWithDraft(t);
  approveGitDraft(repo);
  fs.writeFileSync(repo.labelsFile, 'Express\n');
  return repo;
}

function checkCheckpoint(repo, name = 'shipping') {
  const track = repo.readTrack(name);
  const { uuid, commit } = track.extensions.git.bubbles[1];
  assert.equal(track.bubbles[0].state, 'done');
  assert.equal(commit, repo.git('rev-parse', 'HEAD'));
  assert.equal(repo.git('rev-parse', 'refs/bubble-tracks/checkpoints/' + uuid), commit);
  assert.equal(repo.git('log', '-1', '--format=%(trailers:key=Bubble-UUID,valueonly)'), uuid);
  assert.equal(repo.git('rev-parse', 'HEAD^'), repo.startingCommit);
  assert.equal(repo.git('show', 'HEAD:labels.txt'), 'Express');
  return commit;
}

test('done commits only the named file, saves its hash and pins the original locally', t => {
  const repo = checkout(t);
  const note = path.join(repo.dir, 'notes.txt');
  fs.writeFileSync(note, 'Staged\n');
  repo.git('add', 'notes.txt');
  fs.writeFileSync(note, 'Unstaged\n');
  fs.writeFileSync(path.join(repo.dir, 'scratch.txt'), 'Untracked\n');

  const output = repo.bubble('done', '--commit', 'labels.txt');

  const commit = checkCheckpoint(repo);
  assert.ok(output.includes(commit));
  assert.ok(repo.readTrack().closed);
  assert.equal(repo.git('diff', '--name-only', 'HEAD^', 'HEAD'), 'labels.txt');
  assert.equal(repo.git('show', ':notes.txt'), 'Staged');
  assert.equal(fs.readFileSync(note, 'utf8'), 'Unstaged\n');
  assert.equal(repo.git('status', '--porcelain'), 'AM notes.txt\n?? scratch.txt');
});

test('literal filenames include spaces, new staged files and deletions', t => {
  const repo = checkout(t);
  const file = 'label [1].txt';
  fs.writeFileSync(path.join(repo.dir, file), 'New\n');
  fs.writeFileSync(path.join(repo.dir, 'label 1.txt'), 'Unrelated\n');
  repo.git('add', '--all');
  fs.unlinkSync(repo.labelsFile);
  repo.git('add', 'labels.txt');

  repo.bubble('done', '--commit', '--', file, 'labels.txt');

  assert.equal(repo.git('diff', '--name-only', 'HEAD^', 'HEAD'), file + '\nlabels.txt');
  assert.equal(repo.git('diff', '--cached', '--name-only'), 'label 1.txt');
});

test('an unchanged selection skips the commit even with unrelated staged work', t => {
  const repo = checkout(t);
  repo.git('add', 'labels.txt');

  assert.match(repo.bubble('done', '--commit', '.gitignore'), /skipped empty commit/);

  assert.ok(repo.readTrack().closed);
  assert.equal(repo.readTrack().extensions.git.bubbles[1].commit, undefined);
  assert.equal(repo.git('rev-parse', 'HEAD'), repo.startingCommit);
  assert.equal(repo.git('diff', '--cached', '--name-only'), 'labels.txt');
});

test('plain done never infers acceptance from the index', t => {
  const repo = checkout(t);
  repo.git('add', 'labels.txt');

  repo.bubble('done');

  assert.equal(repo.git('rev-parse', 'HEAD'), repo.startingCommit);
  assert.equal(repo.git('diff', '--cached', '--name-only'), 'labels.txt');
});

test('a partially staged file, a directory and an unknown path each leave the bubble open', t => {
  const repo = checkout(t);
  const before = repo.readTrack();
  repo.git('add', 'labels.txt');
  fs.writeFileSync(repo.labelsFile, 'Newer\n');
  fs.mkdirSync(path.join(repo.dir, 'docs'));
  fs.writeFileSync(path.join(repo.dir, 'docs', 'note.txt'), 'Note\n');
  repo.git('add', 'docs/note.txt');
  const status = repo.git('status', '--porcelain');

  for (const file of ['labels.txt', 'docs', '.', 'missing', '../outside', '.bubble-tracks/shipping.json']) {
    const result = repo.runBubble('done', '--commit', file, '--force');
    assert.equal(result.status, 1, file);
    assert.deepEqual(repo.readTrack(), before);
    assert.equal(repo.git('status', '--porcelain'), status);
    assert.equal(repo.git('rev-parse', 'HEAD'), repo.startingCommit);
  }
  assert.equal(repo.git('show', ':labels.txt'), 'Express');
});

test('a rejecting commit hook leaves the bubble open and allows a clean retry', t => {
  const repo = checkout(t);
  const hook = path.join(repo.dir, '.git', 'hooks', 'pre-commit');
  fs.writeFileSync(hook, '#!/bin/sh\necho "Review failed" >&2\nexit 1\n', { mode: 0o755 });
  const before = repo.readTrack();

  const result = repo.runBubble('done', '--commit', 'labels.txt');

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Review failed/);
  assert.deepEqual(repo.readTrack(), before);
  assert.equal(repo.git('rev-parse', 'HEAD'), repo.startingCommit);
  fs.unlinkSync(hook);
  repo.bubble('done', '--commit', 'labels.txt');
  checkCheckpoint(repo);
});

test('a wrong checkout blocks the commit before changing the track', t => {
  const repo = checkout(t);
  repo.git('switch', '--quiet', 'release');
  const before = repo.readTrack();

  const result = repo.runBubble('done', '--commit', 'labels.txt');

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Expected Git branch/);
  assert.deepEqual(repo.readTrack(), before);
  assert.equal(repo.git('rev-parse', 'HEAD'), repo.startingCommit);
});

test('a later bubble can edit the same file while the first checkpoint stays reachable', t => {
  const repo = checkout(t);
  repo.bubble('add', 'Change label');
  repo.bubble('done', '--commit', 'labels.txt');
  const first = repo.readTrack().extensions.git.bubbles[1];
  fs.writeFileSync(repo.labelsFile, 'Overnight\n');

  repo.bubble('done', '--commit', 'labels.txt');

  const identities = repo.readTrack().extensions.git.bubbles;
  assert.deepEqual(identities[1], first);
  assert.equal(repo.git('rev-parse', 'HEAD^'), first.commit);
  assert.equal(repo.git('rev-parse', 'HEAD'), identities[2].commit);
  assert.equal(repo.git('show', 'refs/bubble-tracks/checkpoints/' + first.uuid + ':labels.txt'), 'Express');
});

test('an occupied checkpoint ref stops completion before Git commits', t => {
  const repo = checkout(t);
  const before = repo.readTrack();
  const ref = 'refs/bubble-tracks/checkpoints/' + before.extensions.git.bubbles[1].uuid;
  repo.git('update-ref', ref, repo.startingCommit);

  const result = repo.runBubble('done', '--commit', 'labels.txt');

  assert.equal(result.status, 1);
  assert.match(result.stderr, /checkpoint already exists/);
  assert.deepEqual(repo.readTrack(), before);
  assert.equal(repo.git('rev-parse', 'HEAD'), repo.startingCommit);
  assert.equal(repo.git('rev-parse', ref), repo.startingCommit);
});

test('a Git fork commits on the shared branch without an empty parent commit', t => {
  const repo = checkout(t);
  repo.bubble('fork', 'labels');
  repo.bubble('git', 'enable');
  repo.bubble('add', 'Choose size');

  repo.bubble('done', '--commit', 'labels.txt');

  checkCheckpoint(repo, 'labels');
  assert.equal(repo.git('branch', '--show-current'), 'bubble/shipping');
  assert.ok(repo.readTrack().closed);
  assert.equal(repo.readTrack().extensions.git.bubbles[1].commit, undefined);
});

test('a hybrid parent still needs separate acceptance after a child checkpoint', t => {
  const repo = checkout(t);
  repo.bubble('switch', '--ownership', 'hybrid');
  repo.bubble('fork', 'labels');
  repo.bubble('git', 'enable');
  repo.bubble('add', 'Choose size');

  const output = repo.bubble('done', '--commit', 'labels.txt');

  checkCheckpoint(repo, 'labels');
  assert.match(output, /stays open for human acceptance/);
  assert.equal(repo.readTrack().bubbles[0].state, 'todo');
});

// Stop the real CLI after a successful Git operation or the first track replacement.
function interrupt(repo, stopAfter) {
  const script = `
    const stop = process.argv.pop();
    const child = require('node:child_process');
    const spawn = child.spawnSync;
    child.spawnSync = (command, args, opts) => {
      const result = spawn(command, args, opts);
      if (command === 'git' && args.includes(stop) && result.status === 0) process.exit(77);
      return result;
    };
    const fs = require('node:fs');
    const rename = fs.renameSync;
    fs.renameSync = (from, to) => {
      rename(from, to);
      if (require('node:path').basename(to) === stop) process.exit(77);
    };
    require('node:module').syncBuiltinESMExports();
    import(require('node:url').pathToFileURL(process.argv[1]));
  `;
  const args = ['-e', script, repo.cli, '--dir', repo.dir, 'done', '--commit', 'labels.txt', stopAfter];
  const result = spawnSync(process.execPath, args, { env: repo.env, encoding: 'utf8' });
  assert.equal(result.status, 77, result.stderr);
}

for (const point of ['commit', 'update-ref', 'shipping.json']) {
  test(`retry after ${point} saves the original commit once and leaves the next bubble open`, t => {
    const repo = checkout(t);
    repo.bubble('add', 'Ship package');
    interrupt(repo, point);
    const original = repo.git('rev-parse', 'HEAD');
    fs.writeFileSync(repo.labelsFile, 'Later work\n');

    const output = repo.bubble('done', '--commit', 'labels.txt');

    assert.match(output, /Recovered interrupted checkpoint/);
    assert.equal(checkCheckpoint(repo), original);
    assert.equal(repo.readTrack().bubbles[1].state, 'todo');
    assert.equal(fs.readFileSync(repo.labelsFile, 'utf8'), 'Later work\n');
    assert.deepEqual(fs.readdirSync(path.join(repo.dir, '.bubble-tracks', '.private')), []);
  });
}

test('retry after the parent save completes fork closure without another commit', t => {
  const repo = checkout(t);
  repo.bubble('fork', 'labels');
  repo.bubble('git', 'enable');
  repo.bubble('add', 'Choose size');
  interrupt(repo, 'shipping.json');
  assert.equal(repo.readTrack().bubbles[0].state, 'done');
  assert.equal(repo.readTrack().closed, undefined);

  repo.bubble('done', '--commit', 'labels.txt');

  checkCheckpoint(repo, 'labels');
  assert.ok(repo.readTrack().closed);
});

test('recovery refuses a replacement with the same parent, filename and UUID but different content', t => {
  const repo = checkout(t);
  const before = repo.readTrack();
  interrupt(repo, 'commit');
  const original = repo.git('rev-parse', 'HEAD');
  fs.writeFileSync(repo.labelsFile, 'Different\n');
  repo.git('add', 'labels.txt');
  const tree = repo.git('write-tree');
  const message = repo.git('log', '-1', '--format=%B');
  const replacement = repo.git('commit-tree', tree, '-p', repo.startingCommit, '-m', message);
  repo.git('update-ref', 'HEAD', replacement, original);

  const result = repo.runBubble('done', '--commit', 'labels.txt');

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Cannot confirm the Git checkpoint/);
  assert.deepEqual(repo.readTrack(), before);
  assert.equal(repo.git('rev-parse', 'HEAD'), replacement);
  assert.equal(repo.git('for-each-ref', 'refs/bubble-tracks/checkpoints'), '');
});
