// Apply the collected replies to one track, keeping each extension in its own namespace.

import type { Track } from '../model.js';
import { ExtensionStatus } from './extensions.const.js';
import type { BaseExtension, ExtensionResults } from './extensions.types.js';
import { checkExtensionResult, checkNamespaces } from './validate.js';
import { ErrorsExtensions } from '../errors/extensions.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';

/**
 * Apply complete namespace replacements and validate the resulting track, even when no extension supplied data.
 *
 * @param track Proposed track from a core operation.
 * @param results Extension replies keyed by registered name.
 * @param field Select `data` for one track, or `sourceData` and `targetData` for the respective sides of a transfer.
 * @param registered Extensions whose validators should check the final namespaces.
 * @returns A shallow copy with updated namespaces, or the same track when no data changed.
 * @throws If an extension reports an error or the resulting namespaces fail validation.
 */
export function applyExtensionData(
  track: Track,
  results: ExtensionResults,
  field: 'data' | 'sourceData' | 'targetData' = 'data',
  registered?: readonly BaseExtension[],
): Track {
  const extensions = { ...track.extensions };
  let changed = false;

  for (const [name, result] of results) {
    checkExtensionResult(name, result);
    if (result.status === ExtensionStatus.Error) {
      MessageWriterService.throwError(ErrorsExtensions.ERROR_EXTENSION_REJECTED(name, result));
    }

    const data = result[field];
    if (data !== undefined) {
      extensions[name] = structuredClone(data);
      changed = true;
    }
  }

  const updated = changed ? { ...track, extensions } : track;
  checkNamespaces(updated, registered);
  return updated;
}
