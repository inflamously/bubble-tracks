// Register built-in extensions and dispatch each operation against one shared snapshot.

import { EXTENSION_NAME } from './extensions.const.js';
import type { Extension, ExtensionContext, ExtensionResult } from './extensions.types.js';
import { snapshot } from './snapshot.js';
import { checkExtensionResult } from './validate.js';

/** Capture the response before the next handler runs. The registry supplies the name. */
function handleExtensionResult(name: string, result: ExtensionResult): ExtensionResult {
  checkExtensionResult(name, result);
  const { status, reason, data } = result;
  if (data === undefined) {
    return { status, reason };
  }

  return { status, reason, data: structuredClone(data) };
}

/** Registration is local to this instance. Map iteration preserves the order supplied by the core. */
export class ExtensionRegistry {
  readonly #handlers = new Map<string, Extension['main']>();

  /** Register handlers in order and reject duplicate names. */
  constructor(extensions: readonly Extension[]) {
    for (const { name, main } of extensions) {
      if (typeof name !== 'string' || !EXTENSION_NAME.test(name)) {
        throw new Error(`Invalid extension name "${name}"`);
      }
      if (this.#handlers.has(name)) {
        throw new Error(`Duplicate extension "${name}"`);
      }
      if (typeof main !== 'function') {
        throw new Error(`Extension "${name}" needs a main function`);
      }

      this.#handlers.set(name, main);
    }
  }

  /** Run every handler on the same frozen snapshot and collect replies by name. */
  dispatch(context: ExtensionContext): ReadonlyMap<string, ExtensionResult> {
    const results = new Map<string, ExtensionResult>();
    if (this.#handlers.size === 0) {
      return results;
    }

    const contextSnapshot = snapshot(context);

    for (const [name, main] of this.#handlers) {
      const result = main(contextSnapshot);
      results.set(name, handleExtensionResult(name, result));
    }
    return results;
  }
}
