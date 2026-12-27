// The CLI and standalone track storage share the same built-in extensions.

import { GitExtension } from '../git/extension.js';
import type { BaseExtension } from './extensions.types.js';

export const BUILTIN_EXTENSIONS: readonly BaseExtension[] = [new GitExtension()];
