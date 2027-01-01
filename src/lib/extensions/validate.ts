// Check result fields and JSON before asking each built-in to validate its own data.

import type { Track } from '../model.js';
import { BUILTIN_EXTENSIONS } from './builtins.js';
import { EXTENSION_NAME, ExtensionStatus } from './extensions.const.js';
import type { BaseExtension, ExtensionResult } from './extensions.types.js';
import { snapshot } from './snapshot.js';
import { ErrorsExtensions } from '../errors/extensions.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';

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

/**
 * Validate one extension namespace before storing or passing it to a hook.
 *
 * @param name Key starting with a lowercase letter, followed by lowercase letters, digits or hyphens.
 * @param data Candidate namespace. The root must be a JSON object.
 * @throws If the name or data cannot be used as an extension namespace.
 */
export function checkExtensionData(name: string, data: unknown): void {
  if (typeof name !== 'string' || !EXTENSION_NAME.test(name) || !isObject(data) || !isJson(data, new Set())) {
    MessageWriterService.throwError(ErrorsExtensions.ERROR_EXTENSION_DATA_INVALID(name));
  }
}

/**
 * Check a hook's reply before interpreting its status.
 *
 * @param name Registered extension name used in diagnostics and namespace checks.
 * @param result Reply with status, reason and any replacement data or proposed action.
 * @throws For an unknown status, blank reason or suggestion, or invalid extension data.
 */
export function checkExtensionResult(name: string, result: ExtensionResult): void {
  if (!result || !Object.values(ExtensionStatus).includes(result.status)) {
    MessageWriterService.throwError(ErrorsExtensions.ERROR_RESULT_STATUS_INVALID(name));
  }

  if (typeof result.reason !== 'string' || result.reason.trim() === '') {
    MessageWriterService.throwError(ErrorsExtensions.ERROR_RESULT_REASON_MISSING(name));
  }

  if (result.propose !== undefined && (typeof result.propose !== 'string' || !result.propose.trim())) {
    MessageWriterService.throwError(ErrorsExtensions.ERROR_RESULT_PROPOSAL_INVALID(name));
  }

  for (const data of [result.data, result.sourceData, result.targetData]) {
    if (data !== undefined) {
      checkExtensionData(name, data);
    }
  }
}

/**
 * Validate every namespace against the current bubble IDs.
 *
 * @param track Track containing the proposed namespaces and bubbles.
 * @param registered Try these validators first, falling back to built-in validators by name.
 * @throws If the namespace structure is invalid or a validator rejects its frozen data.
 */
export function checkNamespaces(track: Track, registered: readonly BaseExtension[] = []): void {
  if (track.extensions === undefined) {
    return;
  }

  if (!isObject(track.extensions)) {
    MessageWriterService.throwError(ErrorsExtensions.ERROR_NAMESPACES_INVALID);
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
