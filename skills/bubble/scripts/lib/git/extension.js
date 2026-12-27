// Git participates only on tracks with an existing Git namespace.
import { storageExtension } from '../extensions/storage.js';
import { updateGitData } from './update.js';
import { validateGitData } from './validate.js';
export const gitExtension = storageExtension('git', {
    update: updateGitData,
    validate: validateGitData,
});
