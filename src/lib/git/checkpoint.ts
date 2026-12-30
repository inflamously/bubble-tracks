// Commit only the files accepted for one bubble. Git owns the index and runs its normal hooks.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { git, runGit } from './command.js';

export interface Checkpoint {
  readonly uuid: string;
  readonly parent: string;
  readonly tree: string;
  readonly files: string[];
}

function checkpointRef(uuid: string): string {
  if (!/^[a-zA-Z0-9_-]+$/.test(uuid)) {
    throw new Error('Invalid bubble UUID for a Git checkpoint');
  }
  return `refs/bubble-tracks/checkpoints/${uuid}`;
}

function projectFile(project: string, file: string): string {
  const relative = path.relative(project, path.resolve(project, file));
  const parts = relative.split(path.sep);
  const outsideProject = !relative || parts[0] === '..' || path.isAbsolute(relative);
  const metadata = parts.some(part => /^(?:\.git|\.bubble-tracks)$/i.test(part));
  if (outsideProject || metadata) {
    throw new Error(`Expected a project file outside Git and track metadata, got "${file}"`);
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
      throw new Error(`Name individual tracked files. For a new file, stage "${file}" first.`);
    }
  }
  if (known.some(file => !files.includes(file))) {
    throw new Error('A checkpoint needs individual files, not a directory');
  }

  // commit --only reads the working copy. Never replace a different staged version.
  const diff = ['diff', '--relative', '--name-only', '--no-renames'];
  const staged = listFiles(dir, files, ...diff, '--cached');
  const unstaged = listFiles(dir, files, ...diff);
  const mixed = staged.find(file => unstaged.includes(file));
  if (mixed) {
    throw new Error(`"${mixed}" has both staged and unstaged edits — separate them before committing`);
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

export function planCheckpoint(dir: string, uuid: string, paths: string[]): Checkpoint | undefined {
  const project = path.dirname(dir);
  const files = [...new Set(paths.map(file => projectFile(project, file)))];
  if (!files.length) {
    return;
  }
  const ref = checkpointRef(uuid);
  if (git(dir, 'rev-parse', '--revs-only', ref)) {
    throw new Error(`Git checkpoint already exists for ${uuid} — inspect ${ref} before continuing`);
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

export function commitFiles(dir: string, checkpoint: Checkpoint, title: string): void {
  const subject = title.replace(/[\r\n]+/g, ' ');
  git(dir, '--literal-pathspecs', 'commit', '--only', '-m', subject, '-m', `Bubble-UUID: ${checkpoint.uuid}`,
    '--', ...checkpoint.files);
}

/** A retry must identify the same child of the original HEAD before it can finish the save. */
export function retainCheckpoint(dir: string, checkpoint: Checkpoint): string {
  const { uuid, parent, tree } = checkpoint;
  const ref = checkpointRef(uuid);
  const commit = git(dir, 'rev-parse', '--verify', 'HEAD');
  const format = '--format=%P%n%T%n%(trailers:key=Bubble-UUID,valueonly)';
  const actual = git(dir, 'log', '-1', format, commit);
  if (actual !== [parent, tree, uuid].join('\n')) {
    throw new Error(`Cannot confirm the Git checkpoint for ${uuid} at HEAD — inspect git log before retrying`);
  }

  // An empty old value means create only. Never move an existing reference, even on retry.
  const saved = git(dir, 'rev-parse', '--revs-only', ref);
  if (!saved) {
    git(dir, 'update-ref', '--no-deref', ref, commit, '');
  } else if (saved !== commit) {
    throw new Error(`Git checkpoint ${ref} already points to a different commit`);
  }
  return commit;
}
