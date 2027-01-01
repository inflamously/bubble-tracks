// Errors when approving a draft.

export const ErrorsDraft = {
  ERROR_NOT_DRAFT: 'the current track is no draft — nothing to approve',
  ERROR_DRAFT_EMPTY: 'the draft has no bubbles — add one before the human approves it',
} as const;
