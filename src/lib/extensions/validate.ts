// Check result fields and JSON before asking each built-in to validate its own data.

import type { Track } from '../model.js';
import { BUILTIN_EXTENSIONS } from './builtins.js';
import { EXTENSION_NAME, ExtensionStatus } from './extensions.const.js';
import type { BaseExtension, ExtensionResult } from './extensions.types.js';
import { snapshot } from './snapshot.js';

/** Accept plain objects, including those created with a null prototype. */
function isObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** JSON.stringify silently drops undefined fields and turns non-finite numbers into null. */
function isJson(value: unknown, parents: Set<object>): boolean {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return true;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value);
  }
  if (!Array.isArray(value) && !isObject(value)) {
    return false;
  }
  if (Object.getOwnPropertySymbols(value).length > 0) {
    return false;
  }
  if (Array.isArray(value) && Object.keys(value).length !== value.length) {
    return false;
  }
  if (parents.has(value)) {
    return false;
  }

  parents.add(value);
  const children = Array.isArray(value) ? value : Object.values(value);
  for (const child of children) {
    if (!isJson(child, parents)) {
      return false;
    }
  }
  parents.delete(value);
  return true;
}

/** Check the extension name and require a JSON object for its data. */
export function checkExtensionData(name: string, data: unknown): void {
  if (typeof name !== 'string' || !EXTENSION_NAME.test(name) || !isObject(data) || !isJson(data, new Set())) {
    throw new Error(`Invalid data for extension "${name}" — expected a named JSON object`);
  }
}

/** Reject a reply with an invalid status, a blank reason or invalid data. */
export function checkExtensionResult(name: string, result: ExtensionResult): void {
  if (!result || !Object.values(ExtensionStatus).includes(result.status)) {
    throw new Error(`Invalid result from extension "${name}" — expected success, warn or error`);
  }

  if (typeof result.reason !== 'string' || result.reason.trim() === '') {
    throw new Error(`Invalid result from extension "${name}" — missing reason`);
  }

  if (result.propose !== undefined && (typeof result.propose !== 'string' || !result.propose.trim())) {
    throw new Error(`Invalid result from extension "${name}" — propose must be nonempty text`);
  }

  for (const data of [result.data, result.sourceData, result.targetData]) {
    if (data !== undefined) {
      checkExtensionData(name, data);
    }
  }
}

/** Check each entry in track.extensions.<domain>.<fields>, then run the registered validators. */
export function checkNamespaces(track: Track, registered: readonly BaseExtension[] = []): void {
  if (track.extensions === undefined) {
    return;
  }

  if (!isObject(track.extensions)) {
    throw new Error('Invalid track extensions — expected an object');
  }

  const ids = Object.freeze(track.bubbles.map(bubble => bubble.id));
  for (const [name, data] of Object.entries(track.extensions)) {
    checkExtensionData(name, data);
    // Standalone loads and saves have no registry. A missing hook still needs its built-in checks.
    const owner = registered.find(extension => extension.name === name && extension.validate)
      ?? BUILTIN_EXTENSIONS.find(extension => extension.name === name);
    owner?.validate?.(snapshot(data), ids);
  }
}
