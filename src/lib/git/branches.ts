// Create a local branch at the current commit. Resuming only inspects the checkout.

import * as path from 'node:path';
import type { TrackBranch } from '../extensions/git/git.types.js';
import { checkGitData } from '../extensions/git/validate.js';
import { parentOf } from '../links/follow.js';
import type { Track } from '../model.js';
import { git } from './command.js';
import { ErrorsGit } from '../errors/git.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';

const WHOLE_REPO = ':/';
const STATUS_OPTIONS = [
  '--porcelain',
  '--untracked-files=all',
  '--ignore-submodules=none',
  '--no-renames',
];

function checkedBranch(bubblesDir: string): string {
  const name = git(bubblesDir, 'branch', '--show-current');
  if (!name) {
    MessageWriterService.throwError(ErrorsGit.ERROR_HEAD_DETACHED);
  }
  if (git(bubblesDir, 'ls-files', '--unmerged', '--', WHOLE_REPO)) {
    MessageWriterService.throwError(ErrorsGit.ERROR_MERGE_CONFLICTS);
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
    MessageWriterService.throwError(ErrorsGit.ERROR_UNRELATED_CHANGES(changes));
  }
}

/** Map a bare track name to its local `bubble/<name>` branch name. */
export function branchName(name: string): string {
  return `bubble/${name}`;
}

/**
 * Check branch creation prerequisites and capture the starting commit without switching branches.
 *
 * @param bubblesDir Project's `.bubble-tracks` directory.
 * @param name Track name without the branch prefix or file extension.
 * @returns The proposed branch name, current branch and exact base commit.
 * @throws On detached or unborn HEAD, unresolved conflicts or unrelated local changes.
 */
export function planBranch(bubblesDir: string, name: string): TrackBranch {
  const base = checkedBranch(bubblesDir);
  const baseCommit = git(bubblesDir, 'rev-parse', '--revs-only', 'HEAD');
  if (!baseCommit) {
    MessageWriterService.throwError(ErrorsGit.ERROR_FIRST_COMMIT_REQUIRED(base));
  }
  checkForUnrelatedChanges(bubblesDir, name);
  return { name: branchName(name), base, baseCommit };
}

/**
 * Create and check out a local branch without setting an upstream.
 *
 * @param bubblesDir Project's `.bubble-tracks` directory.
 * @param branch Plan from {@link planBranch}. The saved base commit pins the starting point.
 * @throws If the branch already exists or Git cannot switch to it.
 */
export function createBranch(bubblesDir: string, branch: TrackBranch): void {
  // -c refuses an existing branch. Pin the start to the commit we are recording.
  git(bubblesDir, 'switch', '--no-track', '-c', branch.name, branch.baseCommit);
}

/** Forks follow the same parent links as completion. Side tracks have an origin instead. */
function branchFor(file: string, track: Track): TrackBranch | undefined {
  const seen = new Set<string>();
  while (track.parent) {
    if (seen.has(file)) {
      MessageWriterService.throwError(ErrorsGit.ERROR_FORK_CYCLE);
    }
    seen.add(file);
    const parent = parentOf(file, track, { includeClosed: true });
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

/**
 * Verify the checkout before resuming a track. A fork inherits its parent's branch.
 *
 * @param file Track JSON path for resolving parent links and locating the project.
 * @param track Loaded track. Drafts and closed tracks skip verification.
 * @returns The verified branch, or `undefined` when no branch applies.
 * @throws If the checkout, merge state or ancestry of the recorded base commit fails verification.
 */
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
    MessageWriterService.throwError(ErrorsGit.ERROR_BRANCH_MISMATCH(branch.name, current));
  }
  git(dir, 'check-ref-format', `refs/heads/${branch.base}`);
  for (const name of [branch.name, branch.base]) {
    try {
      git(dir, 'merge-base', '--is-ancestor', branch.baseCommit, `refs/heads/${name}`);
    } catch (error) {
      MessageWriterService.throwError(ErrorsGit.ERROR_BASE_COMMIT_UNVERIFIED(branch.baseCommit, name, (error as Error).message));
    }
  }
  return branch;
}
