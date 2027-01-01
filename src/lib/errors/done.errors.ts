// Errors when completing the active bubble.

export const ErrorsDone = {
  ERROR_TRACK_EMPTY: 'the track is empty — add a bubble first',
  ERROR_ALL_BUBBLES_DONE: 'all bubbles are already done',
  ERROR_BUBBLE_FOG: (title: string) => `"${title}" is fog — plan it with the human first`,
} as const;
