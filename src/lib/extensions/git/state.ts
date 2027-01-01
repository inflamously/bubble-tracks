// Enable Git and convert the old inline UUID format on read.

import { withBubbleIds, type Track } from '../../model.js';
import type { GitIdentity, LegacyGitTrack } from './git.types.js';
import { identitiesFor } from './update.js';
import { checkGitData } from './validate.js';
import { ErrorsGitIdentity } from '../../errors/git-identity.errors.js';
import { MessageWriterService } from '../../message-protocol/index.js';

/** Fill missing local IDs and Git UUIDs while preserving existing identities. */
export function enableGitData(track: Readonly<Track>): Track {
  const git = track.extensions?.git;
  if (git) {
    checkGitData(git);
    if (track.bubbles.every(bubble => bubble.id !== undefined && git.bubbles[bubble.id])) {
      return track;
    }
  }

  const numbered = withBubbleIds(track);
  const ids = numbered.bubbles.map(bubble => bubble.id);
  const extensions = { ...track.extensions, git: identitiesFor(ids, git, new Map()) };
  return { ...numbered, extensions };
}

/** Old files keep UUIDs inline. Project them into the namespace until the next regular save. */
export function readLegacyGit(track: LegacyGitTrack): Track {
  if (!track.git) {
    return track;
  }

  const { git, bubbles, ...fields } = track;
  const ordinary = bubbles.map(({ uuid, ...bubble }) => bubble);
  const numbered = withBubbleIds({ ...fields, bubbles: ordinary });
  const incoming = new Map<number, GitIdentity>();
  for (const [index, bubble] of numbered.bubbles.entries()) {
    const uuid = bubbles[index]?.uuid;
    if (uuid) {
      incoming.set(bubble.id, { uuid });
    }
  }

  const ids = numbered.bubbles.map(bubble => bubble.id);
  const existing = track.extensions?.git;
  if (existing) {
    checkGitData(existing);
    for (const [id, identity] of incoming) {
      const indexed = existing.bubbles[id];
      if (indexed && indexed.uuid !== identity.uuid) {
        MessageWriterService.throwError(ErrorsGitIdentity.ERROR_UUID_CONFLICT(id));
      }
    }
  }
  const extensions = { ...track.extensions, git: identitiesFor(ids, existing, incoming) };
  return { ...numbered, extensions };
}
