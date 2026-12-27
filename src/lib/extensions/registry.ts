// Register built-in extensions and dispatch each operation against one shared snapshot.

import type { Track } from '../model.js';
import type * as ops from '../ops/index.js';
import type { ExtensionContext, TrackOperation } from './extension-ops.types.js';
import { EXTENSION_NAME } from './extensions.const.js';
import type { Extension, ExtensionResult } from './extensions.types.js';
import { snapshot } from './snapshot.js';
import { applyExtensionData } from './update.js';
import { checkExtensionResult } from './validate.js';

type WriteTrack = (track: Track) => void;

/** Keep a local copy of each extension's functions in registration order. */
export class ExtensionRegistry {
  readonly #extensions: Extension[] = [];

  /** Register handlers in order and reject duplicate names. */
  constructor(extensions: readonly Extension[]) {
    for (const { name, main, validate } of extensions) {
      if (typeof name !== 'string' || !EXTENSION_NAME.test(name)) {
        throw new Error(`Invalid extension name "${name}"`);
      }
      if (this.#extensions.some(extension => extension.name === name)) {
        throw new Error(`Duplicate extension "${name}"`);
      }
      if (typeof main !== 'function') {
        throw new Error(`Extension "${name}" needs a main function`);
      }

      this.#extensions.push({ name, main, validate });
    }
  }

  /** Capture the response before the next handler runs. The registry supplies the name. */
  static #handleExtensionResult(name: string, result: ExtensionResult, operation: ExtensionContext['operation']): ExtensionResult {
    checkExtensionResult(name, result);
    const { status, reason, data, sourceData, targetData } = result;
    if (operation === 'moveTo') {
      if (data !== undefined) {
        throw new Error(`Extension "${name}" must use sourceData or targetData for moveTo`);
      }
      return {
        status,
        reason,
        ...(sourceData !== undefined && { sourceData: structuredClone(sourceData) }),
        ...(targetData !== undefined && { targetData: structuredClone(targetData) }),
      };
    }

    if (sourceData !== undefined || targetData !== undefined) {
      throw new Error(`Extension "${name}" can only use sourceData or targetData for moveTo`);
    }
    if (data !== undefined) {
      return { status, reason, data: structuredClone(data) };
    }
    return { status, reason };
  }

  /** Run every handler on the same frozen snapshot and collect replies by name. */
  dispatch(context: ExtensionContext): ReadonlyMap<string, ExtensionResult> {
    const results = new Map<string, ExtensionResult>();
    if (this.#extensions.length === 0) {
      return results;
    }

    const contextSnapshot = snapshot(context);

    for (const { name, main } of this.#extensions) {
      const result = main(contextSnapshot);
      results.set(name, ExtensionRegistry.#handleExtensionResult(name, result, context.operation));
    }
    return results;
  }

  /** Only the caller's writer can persist the validated track. */
  #commitTrackOperation(context: TrackOperation, write: WriteTrack): void {
    const results = this.dispatch(context);
    const track = applyExtensionData(context.track, results, 'data', this.#extensions);
    write(track);
  }

  /** Both add and insert produce a new bubble. */
  onAdd({ track, bubble }: ReturnType<typeof ops.add>, write: WriteTrack): void {
    this.#commitTrackOperation({ operation: 'add', track, bubble }, write);
  }

  onMove({ track, bubbles }: ReturnType<typeof ops.move>, write: WriteTrack): void {
    this.#commitTrackOperation({ operation: 'move', track, bubbles }, write);
  }

  onRemove({ track, bubbles }: ReturnType<typeof ops.remove>, write: WriteTrack): void {
    this.#commitTrackOperation({ operation: 'remove', track, bubbles }, write);
  }

  /** Both tracks must pass validation before the writer sees either one. */
  onMoveTo(proposal: ReturnType<typeof ops.moveTo>, write: (source: Track, target: Track) => void): void {
    const { source, target, transfers } = proposal;
    const results = this.dispatch({ operation: 'moveTo', source, target, transfers });
    const nextSource = applyExtensionData(source, results, 'sourceData', this.#extensions);
    const nextTarget = applyExtensionData(target, results, 'targetData', this.#extensions);
    write(nextSource, nextTarget);
  }
}
