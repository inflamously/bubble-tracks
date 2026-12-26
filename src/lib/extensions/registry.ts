// Register built-in extensions and dispatch each operation against one shared snapshot.

import { EXTENSION_NAME, ExtensionStatus } from './extensions.const.js';
import type { Extension, ExtensionContext, ExtensionResult } from './extensions.types.js';

/** A bubble can appear in both the track and the operation context. Freeze each object once. */
function freezeSnapshot(value: unknown): void {
  if (value === null || typeof value !== 'object' || Object.isFrozen(value)) {
    return;
  }

  Object.freeze(value);

  for (const child of Object.values(value)) {
    freezeSnapshot(child);
  }
}

/** Capture the response before the next handler runs. The registry supplies the name. */
function handleExtensionResult(name: string, result: ExtensionResult): ExtensionResult {
  if (!result || !Object.values(ExtensionStatus).includes(result.status)) {
    throw new Error(`Invalid result from extension "${name}" — expected success, warn or error`);
  }
  if (typeof result.reason !== 'string' || result.reason.trim() === '') {
    throw new Error(`Invalid result from extension "${name}" — missing reason`);
  }

  return { status: result.status, reason: result.reason };
}

/** Registration is local to this instance. Map iteration preserves the order supplied by the core. */
export class ExtensionRegistry {
  readonly #handlers = new Map<string, Extension['main']>();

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

  dispatch(context: ExtensionContext): ReadonlyMap<string, ExtensionResult> {
    const results = new Map<string, ExtensionResult>();
    if (this.#handlers.size === 0) {
      return results;
    }

    const contextSnapshot = structuredClone(context);
    freezeSnapshot(contextSnapshot);

    for (const [name, main] of this.#handlers) {
      const result = main(contextSnapshot);
      results.set(name, handleExtensionResult(name, result));
    }
    return results;
  }
}
