// Errors while selecting files, committing a bubble or recovering a Git checkpoint.

export const ErrorsCheckpoint = {
  ERROR_CHECKPOINT_UUID_INVALID: 'Invalid bubble UUID for a Git checkpoint',
  ERROR_PROJECT_FILE_INVALID: (file: string) => `Expected a project file outside Git and track metadata, got "${file}"`,
  ERROR_FILE_NOT_TRACKED: (file: string) => `Name individual tracked files. For a new file, stage "${file}" first.`,
  ERROR_DIRECTORY_UNSUPPORTED: 'A checkpoint needs individual files, not a directory',
  ERROR_MIXED_EDITS: (file: string) => `"${file}" has both staged and unstaged edits — separate them before committing`,
  ERROR_CHECKPOINT_EXISTS: (uuid: string, ref: string) =>
    `Git checkpoint already exists for ${uuid} — inspect ${ref} before continuing`,
  ERROR_CHECKPOINT_UNVERIFIED: (uuid: string) =>
    `Cannot confirm the Git checkpoint for ${uuid} at HEAD — inspect git log before retrying`,
  ERROR_CHECKPOINT_REF_CONFLICT: (ref: string) => `Git checkpoint ${ref} already points to a different commit`,
  ERROR_GIT_REQUIRED: 'A Git checkpoint needs Git enabled on this track',
  ERROR_IDENTITY_CHANGED: 'The active track or Git identity changed during the checkpoint',
  ERROR_TRACK_CHANGED: 'The track changed during the checkpoint — inspect it before retrying',
  ERROR_CHECKPOINT_REPLACEMENT: 'Cannot replace an existing checkpoint',
  ERROR_BRANCH_AND_UUID_REQUIRED: 'Git checkpoints require an approved Git track branch and a bubble UUID',
  ERROR_CHECKPOINT_FINISHED: 'Another process finished the checkpoint — run show before continuing',
  ERROR_CHECKPOINT_JOURNAL_INVALID: 'Invalid Git checkpoint journal — inspect the track and Git history',
  ERROR_TRACK_OR_BRANCH_CHANGED: 'The track or branch changed during the checkpoint',
  ERROR_COMMIT_MISSING: 'No new commit at HEAD — check git status before retrying',
  ERROR_ACTIVE_BUBBLE_CHANGED: 'The active bubble changed during the checkpoint',
} as const;
