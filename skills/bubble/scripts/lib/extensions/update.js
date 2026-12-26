// Collect replacement data by registered name and apply it only after validation.
import { builtInStorage } from './builtins.js';
import { ExtensionStatus } from './extensions.const.js';
import { snapshot } from './snapshot.js';
import { checkExtensionData, checkExtensionResult, checkNamespaces } from './validate.js';
/** Only the core applies dispatch results. A failed batch has no effect on the input. */
export function applyExtensionData(track, results) {
    const extensions = { ...track.extensions };
    let changed = false;
    for (const [name, result] of results) {
        checkExtensionResult(name, result);
        if (result.status === ExtensionStatus.Error) {
            throw new Error(result.reason);
        }
        if (result.data === undefined) {
            continue;
        }
        extensions[name] = structuredClone(result.data);
        changed = true;
    }
    if (!changed) {
        return track;
    }
    const updated = { ...track, extensions };
    checkNamespaces(updated);
    return updated;
}
/** Only enabled built-ins receive an update. Unknown data stays on its original track. */
export function syncBubbleData(track, transfer, handlers = builtInStorage) {
    const extensions = { ...track.extensions };
    const ids = track.bubbles.map(bubble => bubble.id);
    const copies = [];
    if (transfer) {
        for (const [original, copy] of transfer.copies) {
            copies.push({ original: original.id, copy: copy.id });
        }
    }
    for (const [name, storage] of handlers) {
        const data = track.extensions?.[name];
        if (data === undefined) {
            continue;
        }
        const source = transfer?.source.extensions?.[name];
        const input = snapshot({ data, ids, source, copies });
        const updated = storage.update(input);
        checkExtensionData(name, updated);
        extensions[name] = structuredClone(updated);
    }
    checkNamespaces({ ...track, extensions }, handlers);
    return extensions;
}
