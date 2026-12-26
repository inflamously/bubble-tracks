// Built-in storage handlers in the order the core calls them.
import { updateGitData } from '../git/update.js';
import { validateGitData } from '../git/validate.js';
export const builtInStorage = new Map([
    ['git', { validate: validateGitData, update: updateGitData }],
]);
