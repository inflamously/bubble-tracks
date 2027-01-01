// Where tracks live: find, name, load and save them.
// Layout: .bubble-tracks/<name>.json per track, .bubble-tracks/current names the active one.
// No `current` file = the default track, .bubble-tracks/track.json (name "track").

import * as fs from 'node:fs';
import * as path from 'node:path';
import { checkNamespaces } from './extensions/validate.js';
import { readLegacyGit } from './extensions/git/state.js';
import { WorkspaceLock } from './journaler/lock.js';
import { readOldFields, type Track } from './model.js';
import { ErrorsStore } from './errors/store.errors.js';
import { MessageWriterService } from './message-protocol/index.js';

/** What findTrack returns: where the current track is, and the track (or why it could not be read). */
export interface Found {
  file: string;
  name: string;
  bubblesDir: string;
  track?: Track;
  contents?: string;
  error?: string;
}

export const TRACK_DIR = '.bubble-tracks';
const CURRENT_FILE = 'current';
export const DEFAULT_NAME = 'track';
const NAME_RE = /^[A-Za-z0-9_-]+$/;
// In-place edits (including linked tracks) retain their version outside the persisted model.
const versions = new WeakMap<Track, { file: string; contents: string }>();

// Names and paths.

/** Validate a bare track name (letters, digits, hyphens and underscores) and return it unchanged. */
export function checkName(name: string | undefined): string {
  if (!name || !NAME_RE.test(name)) {
    MessageWriterService.throwError(ErrorsStore.ERROR_TRACK_NAME_INVALID(name));
  }
  return name;
}

/**
 * Build a track file path without checking the filesystem.
 *
 * @param bubblesDir The workspace's `.bubble-tracks` directory.
 * @param name Validated track name without the extension.
 * @returns Path to the named JSON file.
 */
export const trackPath = (bubblesDir: string, name: string) => path.join(bubblesDir, `${name}.json`);

// Finding tracks.

/** Walk up from `dir` looking for a .bubble-tracks directory. */
export function findBubblesDir(dir: string): string | null {
  let current = path.resolve(dir || '.');
  for (;;) {
    const candidate = path.join(current, TRACK_DIR);
    try {
      if (fs.statSync(candidate).isDirectory()) return candidate;
    } catch {
      /* keep walking */
    }
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

/** Track names in a .bubble-tracks dir, sorted. */
export function listTracks(bubblesDir: string): string[] {
  try {
    return fs
      .readdirSync(bubblesDir)
      .filter((f) => f.endsWith('.json') && NAME_RE.test(f.slice(0, -5)))
      .map((f) => f.slice(0, -5))
      .sort();
  } catch {
    return [];
  }
}

// The current pointer: .bubble-tracks/current names the current track.

/** Read the current pointer in `.bubble-tracks`. Return the default name `track` if missing or invalid. */
export function currentName(bubblesDir: string): string {
  try {
    const name = fs.readFileSync(path.join(bubblesDir, CURRENT_FILE), 'utf8').trim();
    if (NAME_RE.test(name)) return name;
  } catch {
    /* no pointer: the default track */
  }
  return DEFAULT_NAME;
}

/**
 * Write the current pointer, creating its directory if needed. The caller manages the track file.
 *
 * @param bubblesDir Directory containing the workspace's track files.
 * @param name Bare track name to validate and write to `current`.
 */
export function setCurrent(bubblesDir: string, name: string): void {
  fs.mkdirSync(bubblesDir, { recursive: true });
  fs.writeFileSync(path.join(bubblesDir, CURRENT_FILE), checkName(name) + '\n', 'utf8');
}

/** Drop the pointer, so no named track is current (the default track is, if it exists). */
export function clearCurrent(bubblesDir: string): void {
  try {
    fs.unlinkSync(path.join(bubblesDir, CURRENT_FILE));
  } catch {
    /* no pointer: nothing to drop */
  }
}

// Reading and writing one track file.

/** Setup needs the stored fields before the CLI supplies defaults or converts Git data. */
export function readStoredTrack(file: string): { track: Track; contents: string } {
  const contents = fs.readFileSync(file, 'utf8');
  const track = JSON.parse(contents);
  if (!track || !Array.isArray(track.bubbles)) {
    MessageWriterService.throwError(ErrorsStore.ERROR_BUBBLES_MISSING);
  }
  checkNamespaces(track);
  return { track, contents };
}

/**
 * Load an existing track with legacy fields normalized in memory. Keep the version for in-place saves.
 *
 * @param file Path to one track JSON file.
 * @returns The loaded track and exact original `contents`. Pass the contents as `before` when saving a copy.
 */
export function readTrack(file: string): { track: Track; contents: string } {
  const { track, contents } = readStoredTrack(file);
  const loaded = readLegacyGit(readOldFields(track));
  versions.set(loaded, { file, contents });
  return { track: loaded, contents };
}

/** Read a track file with compatibility defaults. Use {@link readTrack} to retain the original text for a proposal. */
export function loadTrack(file: string): Track {
  return readTrack(file).track;
}

/** Validate extension namespaces and format the whole track as indented JSON with a final newline. */
export function serializeTrack(track: Track): string {
  checkNamespaces(track);
  return JSON.stringify(track, null, 2) + '\n';
}

/**
 * Check that the file still matches the version used to prepare a write.
 *
 * @param lock Writer lock held for this workspace.
 * @param file Destination track path.
 * @param before Exact original text. Pass `undefined` when creating a file that must be absent.
 * @throws If the lock does not cover the file or the stored version has changed.
 */
export function checkVersion(lock: WorkspaceLock, file: string, before: string | undefined): void {
  lock.assertHeld(file);
  const actual = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined;
  if (actual !== before) {
    const name = path.basename(file, '.json');
    MessageWriterService.throwError(ErrorsStore.ERROR_TRACK_CHANGED(name));
  }
}

/**
 * Replace a whole file via a temporary file in the same directory.
 *
 * @param lock Workspace lock held by the caller.
 * @param file Path directly inside the locked directory. The caller checks the previous version.
 * @param contents Complete text to write, including any final newline.
 */
export function replaceTrackFile(lock: WorkspaceLock, file: string, contents: string): void {
  lock.assertHeld(file);
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, contents, 'utf8');
  fs.renameSync(tmp, file);
}

/**
 * Validate and save one track while borrowing the caller's lock.
 *
 * @param lock Workspace lock shared by every write in this operation.
 * @param file Destination track path.
 * @param track In-place edit or new proposal to serialize.
 * @param before Original file text for a copied proposal. Omit for an in-place edit to use the tracked version.
 *   Without a known version the destination must be absent.
 * @throws If a concurrent edit changed the file or validation fails.
 */
export function saveLockedTrack(lock: WorkspaceLock, file: string, track: Track, before?: string): void {
  const contents = serializeTrack(track);
  const version = versions.get(track);
  const expected = before ?? (version?.file === file ? version.contents : undefined);
  checkVersion(lock, file, expected);
  replaceTrackFile(lock, file, contents);
  versions.set(track, { file, contents });
}

/**
 * Acquire the workspace lock for a single save. For linked writes use {@link saveLockedTrack}.
 *
 * @param file Path to the destination JSON file.
 * @param track New track, loaded object edited in place, or proposed copy.
 * @param before For a copy, pass the exact `contents` returned by {@link readTrack}. Omit for new or in-place edits.
 */
export function saveTrack(file: string, track: Track, before?: string): void {
  using lock = WorkspaceLock.acquire(path.dirname(file));
  saveLockedTrack(lock, file, track, before);
}

// All of it together: the current track, loaded.

/**
 * Find the current track by walking up from a project directory.
 *
 * @param dir Project directory or any of its subdirectories.
 * @returns `null` if absent, location and `error` on a read failure, or location, `track` and original `contents` on success.
 */
export function findTrack(dir: string): Found | null {
  const bubblesDir = findBubblesDir(dir);
  if (!bubblesDir) return null;
  const name = currentName(bubblesDir);
  const file = trackPath(bubblesDir, name);
  if (!fs.existsSync(file)) return null;
  try {
    return { file, name, bubblesDir, ...readTrack(file) };
  } catch (err) {
    return { file, name, bubblesDir, error: (err as Error).message };
  }
}
