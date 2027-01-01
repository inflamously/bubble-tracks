// Errors when validating, applying or recovering a move between tracks.

export const ErrorsTransfer = {
  ERROR_TRANSFER_ENTRY_INVALID: 'invalid transfer journal entry',
  ERROR_TRANSFER_BUBBLE_INVALID: 'invalid bubble in transfer journal',
  ERROR_ORIGINAL_TRACK_INVALID: 'invalid original track in transfer journal',
  ERROR_TRANSFER_INVALID: 'invalid transfer journal — expected a move between two tracks',
  ERROR_TRACK_CHANGED: (name: string) => `track "${name}" changed during the move — refusing to overwrite it`,
  ERROR_TRACK_REVERTED: (name: string) => `track "${name}" reverted during the move`,
  ERROR_TRANSFER_ALREADY_APPLIED: 'this move was already applied — run show to check bubble numbers',
  ERROR_CHECKSUM_INVALID: 'transfer checksum missing or incorrect — keep both tracks and the journal for review',
  ERROR_RECOVERY_FAILED: (journal: string, reason: string) => `cannot recover ${journal} — ${reason}`,
  ERROR_SAME_TRACK: (name: string) => `"${name}" is the current track — use: move N to M`,
} as const;
