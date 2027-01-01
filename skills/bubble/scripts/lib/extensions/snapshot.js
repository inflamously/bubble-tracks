// Copy plain data before freezing it so handlers cannot change the caller's objects.
/** A bubble can appear in both the track and the operation context. Freeze each object once. */
function freezeSnapshot(value) {
    if (value === null || typeof value !== 'object' || Object.isFrozen(value)) {
        return;
    }
    Object.freeze(value);
    for (const child of Object.values(value)) {
        freezeSnapshot(child);
    }
}
/** Return a deeply frozen copy of plain data, leaving the input untouched. */
export function snapshot(input) {
    const copy = structuredClone(input);
    freezeSnapshot(copy);
    return copy;
}
/**
 * Extract a frozen view of one extension's proposed state.
 *
 * @param name Namespace key owned by the extension.
 * @param track Proposed track after the core operation.
 * @param incoming Transfer context for the destination only. Supplies source data and the local ID mapping.
 * @returns Namespace data and IDs, or `undefined` when this track lacks the namespace.
 */
export function snapshotExtensionData(name, track, incoming) {
    const data = track.extensions?.[name];
    if (data === undefined) {
        return undefined;
    }
    const ids = track.bubbles.map(bubble => bubble.id);
    const source = incoming?.source.extensions?.[name];
    const transfers = incoming?.transfers ?? [];
    return snapshot({ data, ids, ...(source !== undefined && { source }), transfers });
}
//# sourceMappingURL=snapshot.js.map