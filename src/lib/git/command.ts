// Run Git commands from the track's project without inheriting another repository's index.

import { spawnSync } from 'node:child_process';
import * as path from 'node:path';

/** Only explicitly supplied scratch indexes can override the project's index. */
export function runGit(bubblesDir: string, args: string[], indexFile?: string): string {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  if (indexFile) {
    env.GIT_INDEX_FILE = indexFile;
  }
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

export function git(bubblesDir: string, ...args: string[]): string {
  return runGit(bubblesDir, args);
}
