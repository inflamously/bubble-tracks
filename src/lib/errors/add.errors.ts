// Errors when appending or inserting a bubble.

import { ERROR_POSITION_INVALID } from './shared.js';

export const ErrorsAdd = {
  ERROR_ADD_TITLE_MISSING: 'add needs a title',
  ERROR_POSITION_INVALID,
} as const;
