// Check the shape of the Git index and its correspondence to live IDs.

import type { BubbleIds, ExtensionData } from '../extensions.types.js';
import type { GitData, GitIdentity, TrackBranch } from './git.types.js';

const TRACK_BRANCH_NAME = /^bubble\/[A-Za-z0-9_-]+$/;
const FULL_COMMIT_HASH = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;

function isFullCommitHash(value: unknown): value is string {
  return typeof value === 'string' && FULL_COMMIT_HASH.test(value);
}

/** Require a positive integer written exactly as its local ID, so "01" cannot alias "1". */
function assertBubbleId(key: string): void {
  const id = Number(key);
  if (!Number.isSafeInteger(id) || id < 1 || String(id) !== key) {
    throw new Error(`Invalid Git bubble ID "${key}"`);
  }
}

/** Require an identity with a nonempty UUID before checking it against other bubbles. */
function assertGitIdentity(identity: unknown, id: string): asserts identity is GitIdentity {
  if (!identity || typeof identity !== 'object' || !('uuid' in identity)) {
    throw new Error(`Missing Git identity for bubble ID ${id}`);
  }

  if (typeof identity.uuid !== 'string' || !identity.uuid.trim()) {
    throw new Error(`Missing Git UUID for bubble ID ${id}`);
  }
  if ('commit' in identity && !isFullCommitHash(identity.commit)) {
    throw new Error(`Expected a full Git commit hash for bubble ID ${id}`);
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
    throw new Error('extensions.git.branch needs a track branch name, base branch and full base commit');
  }

  const identities = data.bubbles;
  if (!identities || typeof identities !== 'object' || Array.isArray(identities)) {
    throw new Error('extensions.git.bubbles must be an object keyed by bubble ID');
  }

  const seenUuids = new Set<string>();

  for (const [id, identity] of Object.entries(identities)) {
    assertBubbleId(id);
    assertGitIdentity(identity, id);

    if (seenUuids.has(identity.uuid)) {
      throw new Error(`Duplicate Git UUID for bubble ID ${id}`);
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
      throw new Error(`Missing or ambiguous Git identity for bubble ID ${id}`);
    }
  }
  if (remaining.size > 0) {
    throw new Error('Git identities reference missing bubbles');
  }
}
