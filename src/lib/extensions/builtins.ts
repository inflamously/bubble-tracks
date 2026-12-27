// The CLI and standalone track storage share the same built-in extensions.

import { gitExtension } from '../git/extension.js';
import type { Extension } from './extensions.types.js';

export const builtInExtensions: readonly Extension[] = [gitExtension];
