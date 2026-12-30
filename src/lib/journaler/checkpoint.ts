// A checkpoint spans a Git commit, its local ref and the track save. Retry only the unfinished writes.

import * as fs from 'node:fs';
import { crc32 } from 'node:zlib';
import { checkGitData } from '../extensions/git/validate.js';
import { verifyTrackBranch } from '../git/branches.js';
import { commitFiles, planCheckpoint, retainCheckpoint, type Checkpoint } from '../git/checkpoint.js';
import { git } from '../git/command.js';
import { finishBubble } from '../links/index.js';
import { activeBubble, type Bubble, type Track } from '../model.js';
import { done } from '../ops/done.js';
import * as store from '../store.js';
import { activeTrack, type LoadedTrack } from '../tracks/active-track.js';
import { checkpointPath, WorkspaceLock } from './lock.js';

interface Pending extends Checkpoint {
  name: string;
  branch: string;
  id: number;
  before: string;
}

function identityFor(track: Track, id: number) {
  const data = track.extensions?.git;
  if (!data) {
    throw new Error('A Git checkpoint needs Git enabled on this track');
  }
  checkGitData(data);
  const identity = data.bubbles[id];
  if (!identity) {
    throw new Error(`Missing Git identity for bubble ID ${id}`);
  }
  return { data, identity };
}

/** Publish a complete record before Git can advance HEAD. */
function publish(file: string, pending: Pending): void {
  const checksum = crc32(JSON.stringify(pending));
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify({ pending, checksum }), { flag: 'wx', mode: 0o600, flush: true });
  fs.renameSync(temp, file);
}

function finish(lock: WorkspaceLock, loaded: LoadedTrack, pending: Pending): string {
  const { track, file, contents, bubblesDir } = loaded;
  const { data, identity } = identityFor(track, pending.id);
  if (identity.uuid !== pending.uuid || loaded.name !== pending.name) {
    throw new Error('The active track or Git identity changed during the checkpoint');
  }
  if (!identity.commit && contents !== pending.before) {
    throw new Error('The track changed during the checkpoint — inspect it before retrying');
  }

  const commit = retainCheckpoint(bubblesDir, pending);
  if (identity.commit && identity.commit !== commit) {
    throw new Error('Cannot replace an existing checkpoint');
  }
  if (!identity.commit) {
    const bubbles = { ...data.bubbles, [pending.id]: { ...identity, commit } };
    track.extensions = { ...track.extensions, git: { ...data, bubbles } };
    store.saveLockedTrack(lock, file, track, contents);
  }

  const messages = [
    `Git checkpoint ${commit}`,
    ...finishBubble(lock, file, track, { recovering: Boolean(identity.commit) }),
  ];
  fs.unlinkSync(checkpointPath(bubblesDir));
  return messages.join('\n');
}

/** The CLI has already validated completion and marked the bubble done in memory. */
export function saveCheckpoint(lock: WorkspaceLock, loaded: LoadedTrack, bubble: Bubble, files: string[]): string {
  const { name, bubblesDir, file, track, contents } = loaded;
  store.checkVersion(lock, file, contents);
  if (store.currentName(bubblesDir) !== name) {
    throw new Error('The current track changed — run show before retrying');
  }
  const branch = verifyTrackBranch(file, track);
  if (!branch || bubble.id === undefined) {
    throw new Error('Git checkpoints require an approved Git track branch and a bubble UUID');
  }
  const { identity } = identityFor(track, bubble.id);
  if (identity.commit) {
    throw new Error('Cannot replace an existing checkpoint');
  }
  const checkpoint = planCheckpoint(bubblesDir, identity.uuid, files);
  if (!checkpoint) {
    store.saveLockedTrack(lock, file, track, contents);
    return ['No changes in the selected files — skipped empty commit', ...finishBubble(lock, file, track)].join('\n');
  }

  const pending = { ...checkpoint, name, branch: branch.name, id: bubble.id, before: contents };
  const journal = checkpointPath(bubblesDir);
  publish(journal, pending);
  try {
    commitFiles(bubblesDir, checkpoint, bubble.title);
  } catch (error) {
    if (git(bubblesDir, 'rev-parse', '--verify', 'HEAD') === checkpoint.parent) {
      fs.unlinkSync(journal);
    }
    throw error;
  }
  return finish(lock, loaded, pending);
}

/** Never run git commit on recovery or advance a second bubble after a successful track write. */
export function recoverCheckpoint(dir: string): string | undefined {
  const journal = checkpointPath(dir);
  if (!fs.existsSync(journal)) {
    return;
  }
  using lock = WorkspaceLock.acquire(dir, { recovery: true });
  if (!fs.existsSync(journal)) {
    throw new Error('Another process finished the checkpoint — run show before continuing');
  }
  const { pending, checksum }: { pending: Pending; checksum: number } = JSON.parse(fs.readFileSync(journal, 'utf8'));
  if (!pending || crc32(JSON.stringify(pending)) !== checksum) {
    throw new Error('Invalid Git checkpoint journal — inspect the track and Git history');
  }
  const loaded = activeTrack(dir);
  const { file, track } = loaded;
  const branch = verifyTrackBranch(file, { ...track, closed: undefined });
  if (branch?.name !== pending.branch || loaded.name !== pending.name) {
    throw new Error('The track or branch changed during the checkpoint');
  }
  if (git(dir, 'rev-parse', '--verify', 'HEAD') === pending.parent) {
    fs.unlinkSync(journal);
    throw new Error('No new commit at HEAD — check git status before retrying');
  }
  const { identity } = identityFor(track, pending.id);
  if (!identity.commit) {
    if (activeBubble(track)?.id !== pending.id) {
      throw new Error('The active bubble changed during the checkpoint');
    }
    done(track);
  }
  return `Recovered interrupted checkpoint on "${pending.name}"\n${finish(lock, loaded, pending)}`;
}
