// Rebuild the Git index from local IDs, carrying UUIDs across enabled tracks.

import { randomUUID } from 'node:crypto';
import type { BubbleIds, ExtensionUpdate } from '../extensions.types.js';
import type { GitData, GitIdentity } from './git.types.js';
import { checkGitData } from './validate.js';

/** Keep UUIDs for live IDs and generate one only when no local or incoming UUID exists. */
export function identitiesFor(
  ids: BubbleIds,
  git: GitData | undefined,
  incoming: ReadonlyMap<number, GitIdentity>,
): GitData {
  const identities: Record<number, GitIdentity> = {};

  for (const id of ids) {
    if (id === undefined || identities[id]) {
      throw new Error('Git needs a unique numeric ID for each bubble');
    }

    const existing = git?.bubbles[id] ?? incoming.get(id);
    identities[id] = existing ? existing : { uuid: randomUUID() };
  }

  const updated = { ...git, bubbles: identities };

  checkGitData(updated);

  return updated;
}

/** Rebuild Git data after an edit, mapping transferred UUIDs to their new local IDs. */
export function updateGitData({ data, ids, source, transfers }: ExtensionUpdate): GitData {
  checkGitData(data);
  const incoming = new Map<number, GitIdentity>();
  if (source) {
    checkGitData(source);
    for (const { sourceId, targetId } of transfers) {
      if (sourceId === undefined || targetId === undefined) {
        throw new Error('A Git transfer needs both local IDs');
      }

      const identity = source.bubbles[sourceId];
      if (!identity) {
        throw new Error(`Missing Git identity for bubble ID ${sourceId}`);
      }
      incoming.set(targetId, identity);
    }
  }

  return identitiesFor(ids, data, incoming);
}
