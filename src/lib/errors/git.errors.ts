// Errors when running Git or creating and resuming a track branch.

export const ErrorsGit = {
  ERROR_GIT_UNAVAILABLE: (reason: string) => `Cannot run Git for this track — ${reason}`,
  ERROR_COMMAND_FAILED: (stderr: string, args: readonly string[]) => stderr.trim() || `git ${args.join(' ')} failed`,
  ERROR_HEAD_DETACHED: 'HEAD is detached — check out a local branch first',
  ERROR_MERGE_CONFLICTS: 'Resolve Git conflicts before starting or resuming a track branch',
  ERROR_UNRELATED_CHANGES: (changes: string) =>
    `Unrelated local changes block branch creation — check git status first\n${changes.split('\n', 1)[0]}`,
  ERROR_FIRST_COMMIT_REQUIRED: (base: string) =>
    `Git branch "${base}" needs a first commit before starting a track branch`,
  ERROR_FORK_CYCLE: 'Cannot verify a track branch through a fork cycle',
  ERROR_BRANCH_MISMATCH: (expected: string, current: string) =>
    `Expected Git branch "${expected}", found "${current}" — check out "${expected}" before resuming`,
  ERROR_BASE_COMMIT_UNVERIFIED: (commit: string, name: string, reason: string) =>
    `Cannot verify starting commit ${commit} on Git branch "${name}" — ${reason}`,
  ERROR_GIT_DISABLED: 'Enable Git on this track first with "bubble git enable"',
  ERROR_BRANCH_REQUIRES_APPROVAL: 'A Git draft starts its branch on approval — run "bubble approve" when ready',
  ERROR_BRANCH_REQUIRES_PARENT: 'Forks share their parent’s checkout — start the branch on the parent track',
  ERROR_BRANCH_SAVE_FAILED: (name: string, reason: string) =>
    `Created Git branch "${name}" but could not save the track — ${reason}`,
  ERROR_GIT_USAGE: 'usage: git enable | git branch',
} as const;
