// Git opt-in and the shared branch start for draft approval and explicit acceptance.

import { enableGit } from '../extensions/git/identity.js';
import { checkNamespaces } from '../extensions/validate.js';
import { branchName, createBranch, planBranch, verifyTrackBranch } from '../git/branches.js';
import { WorkspaceLock } from '../journaler/lock.js';
import type { Track } from '../model.js';
import * as store from '../store.js';
import { closedError, type LoadedTrack } from '../tracks/active-track.js';

interface GitResult {
  track: Track;
  message: string;
  followUp?: string;
}

/** Do all track checks under the writer lock before asking Git to change the checkout. */
export function startTrackBranch(loaded: LoadedTrack): GitResult {
  const { bubblesDir, contents, file, name, track } = loaded;
  const git = track.extensions?.git;
  if (!git) {
    throw new Error('Enable Git on this track first with "bubble git enable"');
  }
  if (track.draft) {
    throw new Error('A Git draft starts its branch on approval — run "bubble approve" when ready');
  }
  if (track.parent) {
    throw new Error('Forks share their parent’s checkout — start the branch on the parent track');
  }
  using lock = WorkspaceLock.acquire(bubblesDir);
  store.checkVersion(lock, file, contents);
  if (store.currentName(bubblesDir) !== name) {
    throw new Error('The current track changed — run show before retrying');
  }
  const existing = verifyTrackBranch(file, track);
  if (existing) {
    return { track, message: `Already on Git branch "${existing.name}"` };
  }

  const branch = planBranch(bubblesDir, name);
  const updated = { ...track, extensions: { ...track.extensions, git: { ...git, branch } } };
  checkNamespaces(updated);
  createBranch(bubblesDir, branch);
  try {
    store.saveLockedTrack(lock, file, updated, contents);
  } catch (error) {
    throw new Error(`Created Git branch "${branch.name}" but could not save the track — ${(error as Error).message}`);
  }
  return { track: updated, message: `Created and switched to Git branch "${branch.name}" from "${branch.base}" at ${branch.baseCommit}` };
}

/**
 * Handle explicit Git opt-in or branch creation on an open track.
 *
 * @param args Exactly one subcommand. `enable` assigns identities, `branch` can change the checkout.
 * @param loaded Current track with the original file contents for version checks.
 * @returns The resulting track, confirmation and any branch offer for the caller to display.
 */
export function runGitCommand(args: string[], loaded: LoadedTrack): GitResult {
  const { bubblesDir, contents, file, name, track } = loaded;
  const [action] = args;
  if (args.length !== 1 || (action !== 'enable' && action !== 'branch')) {
    throw new Error('usage: git enable | git branch');
  }
  if (track.closed) {
    throw closedError(name);
  }
  if (action === 'branch') {
    return startTrackBranch(loaded);
  }

  const enabled = enableGit(track, bubblesDir);
  if (enabled === track) {
    return { track, message: `Git mode already enabled on track "${name}" — each bubble has a UUID` };
  }
  store.saveTrack(file, enabled, contents);
  const message = `Git mode enabled on track "${name}" — each bubble has a UUID`;
  if (track.draft) {
    return { track: enabled, message, followUp: `Approval will create and switch to Git branch "${branchName(name)}".` };
  }
  if (track.parent) {
    return { track: enabled, message };
  }
  const proposal = `To isolate this track, run "bubble git branch" to create and switch to "${branchName(name)}". Otherwise stay on the current branch.`;
  return { track: enabled, message, followUp: proposal };
}
