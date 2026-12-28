// Apply the collected replies to one track, keeping each extension in its own namespace.

import type { Track } from '../model.js';
import { ExtensionStatus } from './extensions.const.js';
import type { BaseExtension, ExtensionResults } from './extensions.types.js';
import { formatExtensionMessage } from './message-service.js';
import { checkExtensionResult, checkNamespaces } from './validate.js';

/** Validate the final state even when no extension supplied data. */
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
      throw new Error(formatExtensionMessage(name, result));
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
