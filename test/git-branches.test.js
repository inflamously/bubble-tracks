// Approving a Git-enabled draft should start a track branch from release.
// Each test uses the real CLI in its own temporary Git repository.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { approveGitDraft, createGitRepo, createRepoWithDraft } from './support/git-repo.js';

function localBranches(repo) {
  return repo.git('for-each-ref', '--format=%(refname:short)', 'refs/heads').split(/\r?\n/).sort();
}

function assertStillOnRelease(repo) {
  assert.equal(repo.git('branch', '--show-current'), 'release');
  assert.deepEqual(localBranches(repo), ['release']);
  assert.equal(repo.git('rev-parse', 'HEAD'), repo.startingCommit);
}

test('approving a Git draft checks out one new branch at the original commit', t => {
  const repo = createRepoWithDraft(t);
  repo.bubble('git', 'enable');
  const uuid = repo.readTrack().extensions.git.bubbles[1].uuid;
  assert.equal(repo.git('status', '--porcelain'), '');

  repo.bubble('approve');

  const currentBranch = repo.git('branch', '--show-current');
  assert.equal(currentBranch, 'bubble/shipping');
  assert.deepEqual(localBranches(repo), ['release', currentBranch].sort());
  assert.equal(repo.git('rev-parse', 'HEAD'), repo.startingCommit);
  assert.equal(repo.git('rev-parse', 'release'), repo.startingCommit);

  const approved = repo.readTrack();
  assert.equal(approved.draft, undefined);
  assert.deepEqual(approved.extensions.git.branch, {
    name: currentBranch, base: 'release', baseCommit: repo.startingCommit,
  });
  assert.equal(approved.extensions.git.bubbles[1].uuid, uuid);
});

test('enabling Git during planning leaves the draft on its original branch', t => {
  const repo = createRepoWithDraft(t);

  repo.bubble('git', 'enable');

  const track = repo.readTrack();
  assert.equal(track.draft, true);
  assert.ok(track.extensions.git.bubbles[1].uuid);
  assertStillOnRelease(repo);
});

test('approving a plain draft in a Git repository leaves the checkout alone', t => {
  const repo = createRepoWithDraft(t);

  repo.bubble('approve');

  const approved = repo.readTrack();
  assert.equal(approved.draft, undefined);
  assert.equal(approved.extensions?.git, undefined);
  assertStillOnRelease(repo);
});

test('enabling Git after approval does not switch branches without consent', t => {
  const repo = createRepoWithDraft(t);
  repo.bubble('approve');

  const offer = repo.bubble('git', 'enable');

  assert.match(offer, /bubble git branch.*bubble\/shipping/);
  assert.ok(repo.readTrack().extensions.git.bubbles[1].uuid);
  assert.equal(repo.readTrack().extensions.git.branch, undefined);
  assert.doesNotMatch(repo.bubble('switch'), /bubble git branch/);
  assert.doesNotMatch(repo.bubble('git', 'enable'), /bubble git branch/);
  assertStillOnRelease(repo);
});

test('accepting the offer starts one branch and keeps the original UUID', t => {
  const repo = createRepoWithDraft(t);
  repo.bubble('approve');
  repo.bubble('git', 'enable');
  const identities = repo.readTrack().extensions.git.bubbles;

  repo.bubble('git', 'branch');
  repo.bubble('git', 'branch');

  assert.deepEqual(localBranches(repo), ['bubble/shipping', 'release']);
  assert.equal(repo.git('branch', '--show-current'), 'bubble/shipping');
  assert.deepEqual(repo.readTrack().extensions.git.bubbles, identities);
  assert.equal(repo.readTrack().extensions.git.branch.baseCommit, repo.startingCommit);
});

test('rejecting an empty Git draft leaves the original checkout and draft intact', t => {
  const repo = createGitRepo(t);
  repo.bubble('create', 'shipping', '--draft');
  repo.bubble('git', 'enable');
  const originalDraft = repo.readTrack();

  const result = repo.runBubble('approve');

  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /draft has no bubbles/);
  assert.deepEqual(repo.readTrack(), originalDraft);
  assertStillOnRelease(repo);
});

test('an unrelated local edit blocks approval without touching the edit or the draft', t => {
  const repo = createRepoWithDraft(t);
  repo.bubble('git', 'enable');
  const originalDraft = repo.readTrack();
  fs.writeFileSync(repo.labelsFile, 'Local edit\n');
  const originalStatus = repo.git('status', '--porcelain');
  assert.match(originalStatus, /labels\.txt/);

  const result = repo.runBubble('approve');

  assert.equal(result.status, 1, 'approval should stop before switching with unrelated changes');
  assert.deepEqual(repo.readTrack(), originalDraft);
  assert.equal(fs.readFileSync(repo.labelsFile, 'utf8'), 'Local edit\n');
  assert.equal(repo.git('status', '--porcelain'), originalStatus);
  assertStillOnRelease(repo);
});

for (const state of ['untracked', 'staged']) {
  test(`approval refuses ${state} files even with --force`, t => {
    const repo = createRepoWithDraft(t);
    repo.bubble('git', 'enable');
    const draft = repo.readTrack();
    fs.writeFileSync(path.join(repo.dir, 'notes.txt'), 'Keep me\n');
    if (state === 'staged') {
      repo.git('add', 'notes.txt');
    }

    const result = repo.runBubble('approve', '--force');

    assert.equal(result.status, 1);
    assert.match(result.stderr, /Unrelated local changes.*\n.*notes\.txt/);
    assert.equal(repo.git('status', '--porcelain'), state === 'staged' ? 'A  notes.txt' : '?? notes.txt');
    assert.deepEqual(repo.readTrack(), draft);
    assertStillOnRelease(repo);
  });
}

test('approval allows the current plan in a repo that tracks .bubble-tracks', t => {
  const repo = createRepoWithDraft(t);
  repo.git('add', '--force', '.bubble-tracks/shipping.json');
  repo.git('commit', '-qm', 'Plan');

  approveGitDraft(repo);

  assert.equal(repo.git('branch', '--show-current'), 'bubble/shipping');
  assert.equal(repo.readTrack().extensions.git.branch.baseCommit, repo.git('rev-parse', 'release'));
});

test('a name collision never adopts or replaces an existing branch', t => {
  const repo = createRepoWithDraft(t);
  repo.bubble('git', 'enable');
  const draft = repo.readTrack();
  repo.git('branch', 'bubble/shipping');

  const result = repo.runBubble('approve');

  assert.equal(result.status, 1);
  assert.match(result.stderr, /bubble\/shipping/);
  assert.deepEqual(repo.readTrack(), draft);
  assert.equal(repo.git('branch', '--show-current'), 'release');
  assert.equal(repo.git('rev-parse', 'bubble/shipping'), repo.startingCommit);
});

test('a detached checkout leaves the draft and HEAD intact', t => {
  const repo = createRepoWithDraft(t);
  repo.bubble('git', 'enable');
  repo.git('switch', '--quiet', '--detach');

  const result = repo.runBubble('approve');

  assert.equal(result.status, 1);
  assert.match(result.stderr, /HEAD is detached/);
  assert.equal(repo.git('branch', '--show-current'), '');
  assert.equal(repo.git('rev-parse', 'HEAD'), repo.startingCommit);
  assert.deepEqual(localBranches(repo), ['release']);
  assert.equal(repo.readTrack().draft, true);
});

test('a conflict blocks approval without changing the unmerged index entries', t => {
  const repo = createRepoWithDraft(t);
  repo.bubble('git', 'enable');
  repo.git('switch', '--quiet', '-c', 'alternate');
  fs.writeFileSync(repo.labelsFile, 'Small\n');
  repo.git('commit', '-qam', 'Small labels');
  repo.git('switch', '--quiet', 'release');
  fs.writeFileSync(repo.labelsFile, 'Large\n');
  repo.git('commit', '-qam', 'Large labels');
  assert.throws(() => repo.git('merge', 'alternate'));
  const unmerged = repo.git('ls-files', '--unmerged');
  assert.match(unmerged, /labels\.txt/);

  const result = repo.runBubble('approve');

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Resolve Git conflicts/);
  assert.equal(repo.git('ls-files', '--unmerged'), unmerged);
  assert.equal(repo.git('branch', '--show-current'), 'release');
  assert.equal(repo.readTrack().draft, true);
});

test('resume checks the checkout before changing the current track or its ownership', t => {
  const repo = createRepoWithDraft(t);
  approveGitDraft(repo);
  repo.bubble('create', 'other');
  repo.git('switch', '--quiet', 'release');

  const result = repo.runBubble('switch', 'shipping', '--ownership', 'hybrid');

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Expected Git branch "bubble\/shipping", found "release"/);
  assert.equal(repo.git('branch', '--show-current'), 'release');
  assert.equal(repo.readTrack().ownership, undefined);
  assert.match(repo.bubble('switch'), /resumed track "other"/);
});

test('resume allows later commits but rejects unrelated history on the same branch name', t => {
  const repo = createRepoWithDraft(t);
  approveGitDraft(repo);
  repo.git('commit', '--allow-empty', '-qm', 'Later work');
  assert.match(repo.bubble('switch'), /Verified Git branch "bubble\/shipping"/);

  // A new root with identical files has no link to the saved base.
  const unrelated = repo.git('commit-tree', 'HEAD^{tree}', '-m', 'Different root');
  repo.git('update-ref', 'refs/heads/bubble/shipping', unrelated);
  const result = repo.runBubble('switch');

  assert.equal(result.status, 1);
  assert.ok(result.stderr.includes(repo.startingCommit));
  assert.equal(repo.git('rev-parse', 'HEAD'), unrelated);
});

test('nested forks share the parent branch, even when a fork enables its own UUIDs', t => {
  const repo = createRepoWithDraft(t);
  approveGitDraft(repo);
  repo.bubble('fork', 'labels');
  assert.equal(repo.readTrack('labels').extensions, undefined);
  assert.doesNotMatch(repo.bubble('git', 'enable'), /bubble git branch/);
  repo.bubble('add', 'Choose size');
  repo.bubble('fork', 'sizes');

  assert.match(repo.bubble('switch'), /Verified Git branch "bubble\/shipping"/);
  assert.deepEqual(localBranches(repo), ['bubble/shipping', 'release']);
  repo.git('switch', '--quiet', 'release');
  assert.equal(repo.runBubble('switch', 'sizes').status, 1);
  assert.equal(repo.runBubble('switch', 'labels').status, 1);
  assert.equal(repo.git('branch', '--show-current'), 'release');
});
