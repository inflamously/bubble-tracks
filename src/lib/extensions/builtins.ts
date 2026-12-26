// Built-in storage handlers in the order the core calls them.

import { updateGitData } from '../git/update.js';
import { validateGitData } from '../git/validate.js';
import type { StorageHandlers } from './extensions.types.js';

export const builtInStorage: StorageHandlers = new Map([
  ['git', { validate: validateGitData, update: updateGitData }],
]);
