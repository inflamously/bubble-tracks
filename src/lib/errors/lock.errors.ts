// Errors while acquiring or checking a workspace lock.

export const ErrorsLock = {
  ERROR_LOCK_TIMEOUT: 'another track write is in progress after 1 second — run show before retrying',
  ERROR_TRANSFER_PENDING: 'a transfer is pending — run show to recover it',
  ERROR_CHECKPOINT_PENDING: 'A Git checkpoint is pending — retry the original checkpoint command before editing tracks',
  ERROR_LOCK_MISSING: (file: string) => `no workspace lock held for ${file}`,
} as const;
