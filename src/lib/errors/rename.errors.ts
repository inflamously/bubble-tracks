// Errors when renaming a bubble or its track.

export const ErrorsRename = {
  ERROR_RENAME_FOG: (title: string) => `"${title}" is fog — plan it with fill`,
  ERROR_RENAME_TITLE_MISSING: 'rename needs a title',
  ERROR_TITLE_TEXT_MISSING: 'title needs text',
} as const;
