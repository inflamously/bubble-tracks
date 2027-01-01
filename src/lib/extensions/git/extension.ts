// Keep Git identities in sync and require confirmation before a transfer drops UUIDs.

import type { AddSnapshot, MoveSnapshot, RemoveSnapshot, TransferSnapshot } from '../extension-ops.types.js';
import { ExtensionStatus } from '../extensions.const.js';
import type { BaseExtension, ExtensionHook, ExtensionResult } from '../extensions.types.js';
import { snapshotExtensionData } from '../snapshot.js';
import { updateGitData } from './update.js';
import { validateGitData } from './validate.js';

/** Keep Git identities aligned with local bubble IDs on tracks that have the Git namespace. */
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
      ...(input && { data: updateGitData(input) }),
    };
  }

  /** Map incoming UUIDs to destination IDs. Require explicit confirmation before dropping any UUIDs. */
  onMoveTo(context: TransferSnapshot): ExtensionResult {
    const sourceGit = snapshotExtensionData(this.name, context.source);
    const targetGit = snapshotExtensionData(this.name, context.target, context);

    const movesGitBubbles = sourceGit && context.transfers.length > 0;
    if (movesGitBubbles && !targetGit) {
      if (!context.force) {
        return {
          status: ExtensionStatus.Error,
          reason: 'Move paused. Git is disabled on the destination track. Moving would drop the UUIDs.',
          propose: 'To keep them, switch to the destination and run "bubble git enable", then switch back and retry. ' +
            'To move without UUIDs, re-run the move with --force.',
        };
      }

      return {
        status: ExtensionStatus.Warn,
        reason: 'Git is disabled on the destination track. Moved bubbles lose their UUIDs.',
        sourceData: updateGitData(sourceGit),
      };
    }

    return {
      status: ExtensionStatus.Success,
      reason: 'Checked transfer data',
      ...(sourceGit && { sourceData: updateGitData(sourceGit) }),
      ...(targetGit && { targetData: updateGitData(targetGit) }),
    };
  }
}
