// Adapt a namespace's storage handlers to the registry's operation hooks.
import { ExtensionStatus } from './extensions.const.js';
import { snapshot } from './snapshot.js';
/** Storage callbacks see only their own data and local IDs. */
export function storageExtension(name, storage) {
    const { update, validate } = storage;
    function updateTrack(track, transfer) {
        const data = track.extensions?.[name];
        if (data === undefined) {
            return undefined;
        }
        const ids = track.bubbles.map(bubble => bubble.id);
        const source = transfer?.source.extensions?.[name];
        const copies = transfer?.transfers.map(pair => ({ original: pair.original.id, copy: pair.copy.id })) ?? [];
        const updated = update(snapshot({ data, ids, source, copies }));
        if (updated === undefined) {
            throw new Error(`Missing update for extension "${name}"`);
        }
        return updated;
    }
    function onTransfer(context) {
        return {
            status: ExtensionStatus.Success,
            reason: 'Checked transfer data',
            sourceData: updateTrack(context.source),
            targetData: updateTrack(context.target, context),
        };
    }
    function main(context) {
        if (context.operation === 'moveTo') {
            return onTransfer(context);
        }
        return {
            status: ExtensionStatus.Success,
            reason: 'Checked track data',
            data: updateTrack(context.track),
        };
    }
    return { name, main, validate };
}
