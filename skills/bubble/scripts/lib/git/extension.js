// Keep Git identities in sync and warn when a transfer drops UUIDs.
import { ExtensionStatus } from '../extensions/extensions.const.js';
import { snapshotExtensionData } from '../extensions/snapshot.js';
import { updateGitData } from './update.js';
import { validateGitData } from './validate.js';
export class GitExtension {
    name = 'git';
    requiresNamespace = true;
    validate = validateGitData;
    onAdd = this.#syncIdentities;
    onMove = this.#syncIdentities;
    onRemove = this.#syncIdentities;
    #syncIdentities({ track }) {
        const input = snapshotExtensionData(this.name, track);
        return {
            status: ExtensionStatus.Success,
            reason: 'Checked track data',
            data: input && updateGitData(input),
        };
    }
    onMoveTo(context) {
        const source = snapshotExtensionData(this.name, context.source);
        const target = snapshotExtensionData(this.name, context.target, context);
        const losesUuids = source !== undefined && target === undefined;
        return {
            status: losesUuids ? ExtensionStatus.Warn : ExtensionStatus.Success,
            reason: losesUuids
                ? 'Git is disabled on the destination track. Moved bubbles lose their UUIDs.'
                : 'Checked transfer data',
            sourceData: source && updateGitData(source),
            targetData: target && updateGitData(target),
        };
    }
}
