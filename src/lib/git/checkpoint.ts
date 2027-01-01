// Commit only the files accepted for one bubble. Git owns the index and runs its normal hooks.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { git, runGit } from './command.js';
import { ErrorsCheckpoint } from '../errors/checkpoint.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';

export interface Checkpoint {
  readonly uuid: string;
  readonly parent: string;
  readonly tree: string;
  readonly files: string[];
}

function checkpointRef(uuid: string): string {
  if (!/^[a-zA-Z0-9_-]+$/.test(uuid)) {
    MessageWriterService.throwError(ErrorsCheckpoint.ERROR_CHECKPOINT_UUID_INVALID);
  }
  return `refs/bubble-tracks/checkpoints/${uuid}`;
}

function projectFile(project: string, file: string): string {
  const relative = path.relative(project, path.resolve(project, file));
  const parts = relative.split(path.sep);
  const outsideProject = !relative || parts[0] === '..' || path.isAbsolute(relative);
  const metadata = parts.some(part => /^(?:\.git|\.bubble-tracks)$/i.test(part));
  if (outsideProject || metadata) {
    MessageWriterService.throwError(ErrorsCheckpoint.ERROR_PROJECT_FILE_INVALID(file));
  }
  return parts.join('/');
}

/** Use literal names, including spaces, leading dashes and wildcard characters. */
function listFiles(dir: string, files: string[], ...args: string[]): string[] {
  return git(dir, '--literal-pathspecs', ...args, '-z', '--', ...files).split('\0').filter(Boolean);
}

/** A directory pathspec can select a whole subtree, even after the directory was deleted. */
function checkSelection(dir: string, files: string[]): void {
  const known = listFiles(dir, files, 'ls-files', '--with-tree=HEAD');
  for (const file of files) {
    if (!known.includes(file)) {
      MessageWriterService.throwError(ErrorsCheckpoint.ERROR_FILE_NOT_TRACKED(file));
    }
  }
  if (known.some(file => !files.includes(file))) {
    MessageWriterService.throwError(ErrorsCheckpoint.ERROR_DIRECTORY_UNSUPPORTED);
  }

  // commit --only reads the working copy. Never replace a different staged version.
  const diff = ['diff', '--relative', '--name-only', '--no-renames'];
  const staged = listFiles(dir, files, ...diff, '--cached');
  const unstaged = listFiles(dir, files, ...diff);
  const mixed = staged.find(file => unstaged.includes(file));
  if (mixed) {
    MessageWriterService.throwError(ErrorsCheckpoint.ERROR_MIXED_EDITS(mixed));
  }
}

/** Record the exact expected tree before committing, without using unrelated staged edits. */
function selectedTree(dir: string, parent: string, files: string[]): string {
  const index = path.join(dir, '.private', `checkpoint.${process.pid}.index`);
  try {
    runGit(dir, ['read-tree', parent], index);
    runGit(dir, ['--literal-pathspecs', 'add', '--all', '--', ...files], index);
    return runGit(dir, ['write-tree'], index);
  } finally {
    if (fs.existsSync(index)) {
      fs.unlinkSync(index);
    }
  }
}

/**
 * Prepare the expected commit tree in a scratch index, leaving unrelated staged changes out.
 *
 * @param dir Project's `.bubble-tracks` directory.
 * @param uuid Stable Git identity of the bubble to complete.
 * @param paths Individually accepted project files. Stage new files first. Directories and metadata are rejected.
 * @returns A plan for the changed files, or `undefined` when the selection has no changes.
 * @throws If a checkpoint exists, a file is unknown or a selected file has both staged and unstaged edits.
 */
export function planCheckpoint(dir: string, uuid: string, paths: string[]): Checkpoint | undefined {
  const project = path.dirname(dir);
  const files = [...new Set(paths.map(file => projectFile(project, file)))];
  if (!files.length) {
    return;
  }
  const ref = checkpointRef(uuid);
  if (git(dir, 'rev-parse', '--revs-only', ref)) {
    MessageWriterService.throwError(ErrorsCheckpoint.ERROR_CHECKPOINT_EXISTS(uuid, ref));
  }
  checkSelection(dir, files);
  const parent = git(dir, 'rev-parse', '--verify', 'HEAD');
  const changed = listFiles(dir, files, 'diff', '--relative', '--no-renames', '--name-only', parent);
  if (!changed.length) {
    return;
  }
  const tree = selectedTree(dir, parent, changed);
  return { uuid, parent, tree, files: changed };
}

/**
 * Commit the selected working copies with Git's normal hooks.
 *
 * @param dir Project's `.bubble-tracks` directory.
 * @param checkpoint Plan from {@link planCheckpoint}, including the accepted files and bubble UUID.
 * @param title Bubble title used as a single-line subject. The UUID goes in a commit trailer.
 */
export function commitFiles(dir: string, checkpoint: Checkpoint, title: string): void {
  const subject = title.replace(/[\r\n]+/g, ' ');
  git(dir, '--literal-pathspecs', 'commit', '--only', '-m', subject, '-m', `Bubble-UUID: ${checkpoint.uuid}`,
    '--', ...checkpoint.files);
}

/**
 * Check HEAD against the expected parent, tree and UUID before retaining the checkpoint.
 *
 * @param dir Project's `.bubble-tracks` directory.
 * @param checkpoint Original plan, including on retries after an interrupted save.
 * @returns The verified commit ID. An existing reference to that same commit is safe to reuse.
 * @throws If HEAD differs from the plan or the reference points elsewhere.
 */
export function retainCheckpoint(dir: string, checkpoint: Checkpoint): string {
  const { uuid, parent, tree } = checkpoint;
  const ref = checkpointRef(uuid);
  const commit = git(dir, 'rev-parse', '--verify', 'HEAD');
  const format = '--format=%P%n%T%n%(trailers:key=Bubble-UUID,valueonly)';
  const actual = git(dir, 'log', '-1', format, commit);
  if (actual !== [parent, tree, uuid].join('\n')) {
    MessageWriterService.throwError(ErrorsCheckpoint.ERROR_CHECKPOINT_UNVERIFIED(uuid));
  }

  // An empty old value means create only. Never move an existing reference, even on retry.
  const saved = git(dir, 'rev-parse', '--revs-only', ref);
  if (!saved) {
    git(dir, 'update-ref', '--no-deref', ref, commit, '');
  } else if (saved !== commit) {
    MessageWriterService.throwError(ErrorsCheckpoint.ERROR_CHECKPOINT_REF_CONFLICT(ref));
  }
  return commit;
}
