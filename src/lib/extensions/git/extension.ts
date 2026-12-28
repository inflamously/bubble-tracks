// Keep Git identities in sync and warn when a transfer drops UUIDs.

import type { AddSnapshot, MoveSnapshot, RemoveSnapshot, TransferSnapshot } from '../extension-ops.types.js';
import { ExtensionStatus } from '../extensions.const.js';
import type { BaseExtension, ExtensionHook, ExtensionResult } from '../extensions.types.js';
import { snapshotExtensionData } from '../snapshot.js';
import { updateGitData } from './update.js';
import { validateGitData } from './validate.js';

export class GitExtension implements BaseExtension {
  readonly name = 'git';
  readonly requiresNamespace = true;
  readonly validate = validateGitData;
  readonly onAdd: ExtensionHook<AddSnapshot> = this.#syncIdentities;
  readonly onMove: ExtensionHook<MoveSnapshot> = this.#syncIdentities;
  readonly onRemove: ExtensionHook<RemoveSnapshot> = this.#syncIdentities;

  #syncIdentities({ track }: AddSnapshot | MoveSnapshot | RemoveSnapshot): ExtensionResult {
    const input = snapshotExtensionData(this.name, track);
    return {
      status: ExtensionStatus.Success,
      reason: 'Checked track data',
      data: input && updateGitData(input),
    };
  }

  onMoveTo(context: TransferSnapshot): ExtensionResult {
    const source = snapshotExtensionData(this.name, context.source);
    const target = snapshotExtensionData(this.name, context.target, context);
    const canCorruptUUID = source !== undefined && target === undefined;
    return {
      status: canCorruptUUID ? ExtensionStatus.Warn : ExtensionStatus.Success,
      reason: canCorruptUUID
        ? 'Git is disabled on the destination track. Moved bubbles lose their UUIDs.'
        : 'Checked transfer data',
      propose: canCorruptUUID ? 'Please enable git integration on either of the tracks to avoid uuid corruption.' : undefined,
      sourceData: source && updateGitData(source),
      targetData: target && updateGitData(target),
    };
  }
}
