// Errors when requesting research, review or verification.

export const ErrorsWorkflow = {
  ERROR_RESEARCH_CLOSED: (name: string) => `track "${name}" is closed (read-only) — its bubbles can't take findings`,
  ERROR_REVIEW_USAGE: 'usage: review (it reviews the active bubble and takes nothing else)',
  ERROR_REVIEW_CLOSED: (name: string) => `track "${name}" is closed (read-only) — nothing left to review`,
  ERROR_REVIEW_DRAFT: (name: string) =>
    `track "${name}" is a draft — no work to review before the human approves it: approve`,
  ERROR_REVIEW_NO_ACTIVE_BUBBLE: (name: string) => `track "${name}" has no active bubble — nothing to review`,
  ERROR_REVIEW_FOG: (position: number) => `#${position} is fog — nothing was built to review; the human plans it first`,
  ERROR_VERIFY_USAGE: 'usage: verify',
  ERROR_VERIFY_CLOSED: (name: string) => `track "${name}" is closed (read-only) — nothing left to verify`,
  ERROR_VERIFY_EMPTY: (name: string) => `track "${name}" has no bubbles — nothing to verify`,
} as const;
