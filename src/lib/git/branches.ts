// Create a local branch at the current commit. Resuming only inspects the checkout.

import { spawnSync } from 'node:child_process';
import * as path from 'node:path';
import type { TrackBranch } from '../extensions/git/git.types.js';
import { checkGitData } from '../extensions/git/validate.js';
import { parentOf } from '../links/follow.js';
import type { Track } from '../model.js';

const WHOLE_REPO = ':/';
const STATUS_OPTIONS = [
  '--porcelain',
  '--untracked-files=all',
  '--ignore-submodules=none',
  '--no-renames',
];

/** Run from the project that owns the track, even when called from a hook in another repo. */
function git(bubblesDir: string, ...args: string[]): string {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  const result = spawnSync('git', ['--no-optional-locks', '--no-replace-objects', ...args], {
    cwd: path.dirname(bubblesDir), env, encoding: 'utf8',
  });
  if (result.error) {
    throw new Error(`Cannot run Git for this track — ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(result.stderr.trim() || `git ${args.join(' ')} failed`);
  }
  return result.stdout.trimEnd();
}

function checkedBranch(bubblesDir: string): string {
  const name = git(bubblesDir, 'branch', '--show-current');
  if (!name) {
    throw new Error('HEAD is detached — check out a local branch first');
  }
  if (git(bubblesDir, 'ls-files', '--unmerged', '--', WHOLE_REPO)) {
    throw new Error('Resolve Git conflicts before starting or resuming a track branch');
  }
  return name;
}

/** Planning itself changes the draft, current pointer and writer lock. */
function checkForUnrelatedChanges(bubblesDir: string, name: string): void {
  const folder = path.basename(bubblesDir);
  const exclusions = [
    `:(exclude,literal)${folder}/${name}.json`,
    `:(exclude,literal)${folder}/current`,
    `:(exclude,glob)${folder}/.private/transfer.${process.pid}.*.lock`,
  ];

  const changes = git(bubblesDir, 'status', ...STATUS_OPTIONS, '--', WHOLE_REPO, ...exclusions);
  if (changes) {
    const firstChange = changes.split('\n', 1)[0];
    throw new Error(`Unrelated local changes block branch creation — check git status first\n${firstChange}`);
  }
}

export function branchName(name: string): string {
  return `bubble/${name}`;
}

export function planBranch(bubblesDir: string, name: string): TrackBranch {
  const base = checkedBranch(bubblesDir);
  const baseCommit = git(bubblesDir, 'rev-parse', '--revs-only', 'HEAD');
  if (!baseCommit) {
    throw new Error(`Git branch "${base}" needs a first commit before starting a track branch`);
  }
  checkForUnrelatedChanges(bubblesDir, name);
  return { name: branchName(name), base, baseCommit };
}

export function createBranch(bubblesDir: string, branch: TrackBranch): void {
  // -c refuses an existing branch. Pin the start to the commit we are recording.
  git(bubblesDir, 'switch', '--no-track', '-c', branch.name, branch.baseCommit);
}

/** Forks follow the same parent links as completion. Side tracks have an origin instead. */
function branchFor(file: string, track: Track): TrackBranch | undefined {
  const seen = new Set<string>();
  while (track.parent) {
    if (seen.has(file)) {
      throw new Error('Cannot verify a track branch through a fork cycle');
    }
    seen.add(file);
    const parent = parentOf(file, track);
    if (!parent) {
      return;
    }
    ({ file, track } = parent);
  }
  const data = track.extensions?.git;
  if (data) {
    checkGitData(data);
    return data.branch;
  }
}

/** Check before changing ownership, the current pointer or either side of a fork. */
export function verifyTrackBranch(file: string, track: Track): TrackBranch | undefined {
  if (track.draft || track.closed) {
    return;
  }
  const branch = branchFor(file, track);
  if (!branch) {
    return;
  }
  const dir = path.dirname(file);
  const current = checkedBranch(dir);
  if (current !== branch.name) {
    throw new Error(`Expected Git branch "${branch.name}", found "${current}" — check out "${branch.name}" before resuming`);
  }
  git(dir, 'check-ref-format', `refs/heads/${branch.base}`);
  for (const name of [branch.name, branch.base]) {
    try {
      git(dir, 'merge-base', '--is-ancestor', branch.baseCommit, `refs/heads/${name}`);
    } catch (error) {
      throw new Error(`Cannot verify starting commit ${branch.baseCommit} on Git branch "${name}" — ${(error as Error).message}`);
    }
  }
  return branch;
}
