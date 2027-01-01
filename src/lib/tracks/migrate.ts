// Upgrade local bubble IDs and legacy Git identities during project setup.

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { LegacyGitTrack } from '../extensions/git/git.types.js';
import * as git from '../extensions/git/state.js';
import { WorkspaceLock } from '../journaler/lock.js';
import * as model from '../model.js';
import * as store from '../store.js';
import { ErrorsStore } from '../errors/store.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';

interface Migration {
  file: string;
  before: string;
  after: string;
}

/** Preserve every assigned ID. Guessing which duplicate owns a link would break it. */
function checkIds(track: model.Track): void {
  const seen = new Set<number>();
  for (const bubble of track.bubbles) {
    if (typeof bubble?.title !== 'string' || !['todo', 'active', 'fog', 'done'].includes(bubble.state)) {
      MessageWriterService.throwError(ErrorsStore.ERROR_BUBBLE_INVALID);
    }
    const id = bubble.id;
    if (id === undefined) {
      continue;
    }
    if (!Number.isSafeInteger(id) || id < 1 || seen.has(id)) {
      MessageWriterService.throwError(ErrorsStore.ERROR_BUBBLE_ID_INVALID(id));
    }
    seen.add(id);
  }
  if (track.nextId !== undefined && (!Number.isSafeInteger(track.nextId) || track.nextId < 0)) {
    MessageWriterService.throwError(ErrorsStore.ERROR_NEXT_ID_INVALID);
  }
}

/** Keep unrelated fields exactly as stored, including older owner and fog fields. */
function migrate(track: LegacyGitTrack): model.Track | undefined {
  if (track.closed) {
    return;
  }
  checkIds(track);
  if (track.git === true) {
    return git.readLegacyGit(track);
  }

  // An empty track normally has no counter yet.
  if (track.bubbles.length === 0 && track.nextId === undefined) {
    return;
  }
  const numbered = model.withBubbleIds(track);
  if (numbered.nextId !== track.nextId) {
    return numbered;
  }
}

/** Validate every proposed track before writing the first backup or replacement. */
function plan(dir: string): Migration[] {
  const changes: Migration[] = [];
  for (const name of store.listTracks(dir)) {
    const file = store.trackPath(dir, name);
    if (!fs.lstatSync(file).isFile()) {
      continue;
    }
    try {
      const { track, contents } = store.readStoredTrack(file);
      const updated = migrate(track);
      if (!updated) {
        continue;
      }
      if (!Number.isSafeInteger(updated.nextId)) {
        MessageWriterService.throwError(ErrorsStore.ERROR_BUBBLE_IDS_EXHAUSTED);
      }
      changes.push({ file, before: contents, after: store.serializeTrack(updated) });
    } catch (error) {
      MessageWriterService.throwError(ErrorsStore.ERROR_MIGRATION_FAILED(file, (error as Error).message));
    }
  }
  return changes;
}

/** Back up the entire batch before replacing any track. Roll back only our own writes. */
function apply(dir: string, changes: Migration[]): void {
  using lock = WorkspaceLock.acquire(dir);
  for (const { file, before } of changes) {
    store.checkVersion(lock, file, before);
  }
  for (const { file, before } of changes) {
    store.replaceTrackFile(lock, `${file}.bak`, before);
  }

  const saved: Migration[] = [];
  try {
    for (const change of changes) {
      store.checkVersion(lock, change.file, change.before);
      store.replaceTrackFile(lock, change.file, change.after);
      saved.push(change);
    }
  } catch (error) {
    for (const { file, before, after } of saved) {
      store.checkVersion(lock, file, after);
      store.replaceTrackFile(lock, file, before);
    }
    throw error;
  }
}

/**
 * Upgrade missing local bubble IDs and legacy Git data for open tracks during setup.
 *
 * @param project Project root. Only files in its own `.bubble-tracks` directory participate.
 * @param dryRun Validate and list changes without acquiring a lock or writing backups.
 * @returns Paths of tracks that need migration, whether previewed or written.
 * @throws If validation fails. A real migration backs up the whole batch before replacing files.
 */
export function migrateProjectTracks(project: string, dryRun: boolean): string[] {
  const dir = path.join(project, store.TRACK_DIR);
  if (!fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
    return [];
  }
  const changes = plan(dir);
  if (!dryRun && changes.length) {
    apply(dir, changes);
  }
  return changes.map(change => change.file);
}
