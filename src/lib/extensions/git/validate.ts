// Check the shape of the Git index and its correspondence to live IDs.

import type { BubbleIds, ExtensionData } from '../extensions.types.js';
import type { GitData, GitIdentity, TrackBranch } from './git.types.js';
import { ErrorsGitIdentity } from '../../errors/git-identity.errors.js';
import { MessageWriterService } from '../../message-protocol/index.js';

const TRACK_BRANCH_NAME = /^bubble\/[A-Za-z0-9_-]+$/;
const FULL_COMMIT_HASH = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;

function isFullCommitHash(value: unknown): value is string {
  return typeof value === 'string' && FULL_COMMIT_HASH.test(value);
}

/** Require a positive integer written exactly as its local ID, so "01" cannot alias "1". */
function assertBubbleId(key: string): void {
  const id = Number(key);
  if (!Number.isSafeInteger(id) || id < 1 || String(id) !== key) {
    MessageWriterService.throwError(ErrorsGitIdentity.ERROR_BUBBLE_ID_INVALID(key));
  }
}

/** Require an identity with a nonempty UUID before checking it against other bubbles. */
function assertGitIdentity(identity: unknown, id: string): asserts identity is GitIdentity {
  if (!identity || typeof identity !== 'object' || !('uuid' in identity)) {
    MessageWriterService.throwError(ErrorsGitIdentity.ERROR_IDENTITY_MISSING(id));
  }

  if (typeof identity.uuid !== 'string' || !identity.uuid.trim()) {
    MessageWriterService.throwError(ErrorsGitIdentity.ERROR_UUID_MISSING(id));
  }
  if ('commit' in identity && !isFullCommitHash(identity.commit)) {
    MessageWriterService.throwError(ErrorsGitIdentity.ERROR_COMMIT_HASH_INVALID(id));
  }
}

function isTrackBranch(branch: ExtensionData[string]): branch is TrackBranch {
  if (!branch || typeof branch !== 'object' || !('name' in branch)) {
    return false;
  }

  const { name, base, baseCommit } = branch;
  const validName = typeof name === 'string' && TRACK_BRANCH_NAME.test(name);
  const validBase = typeof base === 'string' && base.length > 0;
  const validCommit = isFullCommitHash(baseCommit);
  return validName && validBase && validCommit;
}

/** Check the Git index and its entries before reading identities by ID. */
export function checkGitData(data: ExtensionData): asserts data is GitData {
  if (data.branch !== undefined && !isTrackBranch(data.branch)) {
    MessageWriterService.throwError(ErrorsGitIdentity.ERROR_BRANCH_INVALID);
  }

  const identities = data.bubbles;
  if (!identities || typeof identities !== 'object' || Array.isArray(identities)) {
    MessageWriterService.throwError(ErrorsGitIdentity.ERROR_IDENTITIES_INVALID);
  }

  const seenUuids = new Set<string>();

  for (const [id, identity] of Object.entries(identities)) {
    assertBubbleId(id);
    assertGitIdentity(identity, id);

    if (seenUuids.has(identity.uuid)) {
      MessageWriterService.throwError(ErrorsGitIdentity.ERROR_UUID_DUPLICATE(id));
    }

    seenUuids.add(identity.uuid);
  }
}

/**
 * Require one Git identity per current bubble with no leftover entries.
 *
 * @param data Git extension namespace to validate.
 * @param ids Local bubble IDs after the proposed operation.
 * @throws If an ID is missing, repeated or has no matching identity, or an identity no longer has a bubble.
 */
export function validateGitData(data: ExtensionData, ids: BubbleIds): void {
  checkGitData(data);
  const remaining = new Set(Object.keys(data.bubbles));
  for (const id of ids) {
    if (id === undefined || !remaining.delete(String(id))) {
      MessageWriterService.throwError(ErrorsGitIdentity.ERROR_IDENTITY_UNRESOLVED(id));
    }
  }
  if (remaining.size > 0) {
    MessageWriterService.throwError(ErrorsGitIdentity.ERROR_IDENTITIES_ORPHANED);
  }
}
