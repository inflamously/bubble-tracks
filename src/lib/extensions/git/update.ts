// Rebuild the Git index from local IDs, carrying UUIDs across enabled tracks.

import { randomUUID } from 'node:crypto';
import type { BubbleIds, ExtensionUpdate } from '../extensions.types.js';
import type { GitData, GitIdentity } from './git.types.js';
import { checkGitData } from './validate.js';
import { ErrorsGitIdentity } from '../../errors/git-identity.errors.js';
import { MessageWriterService } from '../../message-protocol/index.js';

/**
 * Rebuild the Git namespace for the surviving bubbles, generating UUIDs only for new identities.
 *
 * @param ids Local bubble IDs after the operation. Each must be present and unique.
 * @param git Existing namespace, or `undefined` when enabling Git for the first time.
 * @param incoming Identities keyed by destination ID. Existing local entries take precedence.
 * @returns Updated Git data with obsolete entries removed.
 */
export function identitiesFor(
  ids: BubbleIds,
  git: GitData | undefined,
  incoming: ReadonlyMap<number, GitIdentity>,
): GitData {
  const identities: Record<number, GitIdentity> = {};

  for (const id of ids) {
    if (id === undefined || identities[id]) {
      MessageWriterService.throwError(ErrorsGitIdentity.ERROR_UNIQUE_IDS_REQUIRED);
    }

    const existing = git?.bubbles[id] ?? incoming.get(id);
    identities[id] = existing ? existing : { uuid: randomUUID() };
  }

  const updated = { ...git, bubbles: identities };

  checkGitData(updated);

  return updated;
}

/**
 * Carry Git identities across an edit or a move between enabled tracks.
 *
 * @param update Current namespace and IDs. On the destination, include source data and the transfer ID pairs.
 * @returns The new namespace keyed by the resulting local IDs.
 * @throws If an incoming ID or its source identity is missing.
 */
export function updateGitData({ data, ids, source, transfers }: ExtensionUpdate): GitData {
  checkGitData(data);
  const incoming = new Map<number, GitIdentity>();
  if (source) {
    checkGitData(source);
    for (const { sourceId, targetId } of transfers) {
      if (sourceId === undefined || targetId === undefined) {
        MessageWriterService.throwError(ErrorsGitIdentity.ERROR_TRANSFER_IDS_MISSING);
      }

      const identity = source.bubbles[sourceId];
      if (!identity) {
        MessageWriterService.throwError(ErrorsGitIdentity.ERROR_IDENTITY_MISSING(sourceId));
      }
      incoming.set(targetId, identity);
    }
  }

  return identitiesFor(ids, data, incoming);
}
