// Run Git commands from the track's project without inheriting another repository's index.

import { spawnSync } from 'node:child_process';
import * as path from 'node:path';
import { ErrorsGit } from '../errors/git.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';

/**
 * Run Git from the project directory after stripping inherited `GIT_*` environment variables.
 *
 * @param bubblesDir The project's `.bubble-tracks` directory. Its parent becomes the working directory.
 * @param args Git subcommand and arguments as individual words, without a leading `git`.
 * @param indexFile Optional scratch index. Omit to use the project's index.
 * @returns Standard output with trailing whitespace removed.
 * @throws If Git fails to start or exits unsuccessfully.
 */
export function runGit(bubblesDir: string, args: string[], indexFile?: string): string {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  if (indexFile) {
    env.GIT_INDEX_FILE = indexFile;
  }
  const result = spawnSync('git', ['--no-optional-locks', '--no-replace-objects', ...args], {
    cwd: path.dirname(bubblesDir), env, encoding: 'utf8',
  });
  if (result.error) {
    MessageWriterService.throwError(ErrorsGit.ERROR_GIT_UNAVAILABLE(result.error.message));
  }
  if (result.status !== 0) {
    MessageWriterService.throwError(ErrorsGit.ERROR_COMMAND_FAILED(result.stderr, args));
  }
  return result.stdout.trimEnd();
}

/**
 * Run Git using the project's index. Use {@link runGit} for an explicit scratch index.
 *
 * @param bubblesDir Path to `.bubble-tracks`. Git runs in its parent directory.
 * @param args Git subcommand and arguments passed as separate words.
 * @returns Standard output without trailing whitespace.
 */
export function git(bubblesDir: string, ...args: string[]): string {
  return runGit(bubblesDir, args);
}
