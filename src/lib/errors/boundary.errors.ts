// Errors when replacing or clearing a boundary.

import { CONFIRM_FORCE } from './shared.js';

export const ErrorsBoundary = {
  ERROR_BOUNDARY_CONFIRM: (title: string, boundary: string, clear: boolean) =>
    `that ${clear ? 'clears' : 'replaces'} the boundary on "${title}": ${boundary} — ${CONFIRM_FORCE}`,
} as const;
