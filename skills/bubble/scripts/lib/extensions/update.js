// Apply the collected replies to one track, keeping each extension in its own namespace.
import { ExtensionStatus } from './extensions.const.js';
import { extensionReason } from './messages.js';
import { checkExtensionResult, checkNamespaces } from './validate.js';
/** Validate the final state even when no extension supplied data. */
export function applyExtensionData(track, results, field = 'data', registered) {
    const extensions = { ...track.extensions };
    let changed = false;
    for (const [name, result] of results) {
        checkExtensionResult(name, result);
        if (result.status === ExtensionStatus.Error) {
            throw new Error(extensionReason(name, result.reason));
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
