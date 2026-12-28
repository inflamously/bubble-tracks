// Where tracks live: find, name, load and save them.
// Layout: .bubble-tracks/<name>.json per track, .bubble-tracks/current names the active one.
// No `current` file = the default track, .bubble-tracks/track.json (name "track").

import * as fs from 'node:fs';
import * as path from 'node:path';
import { checkNamespaces } from './extensions/validate.js';
import { readLegacyGit } from './extensions/git/state.js';
import { WorkspaceLock } from './journaler/lock.js';
import { readOldFields, type Track } from './model.js';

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

export function checkName(name: string | undefined): string {
  if (!name || !NAME_RE.test(name)) throw new Error(`bad track name "${name || ''}" (letters, digits, - and _ only)`);
  return name;
}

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

export function currentName(bubblesDir: string): string {
  try {
    const name = fs.readFileSync(path.join(bubblesDir, CURRENT_FILE), 'utf8').trim();
    if (NAME_RE.test(name)) return name;
  } catch {
    /* no pointer: the default track */
  }
  return DEFAULT_NAME;
}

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
  if (!track || !Array.isArray(track.bubbles)) throw new Error('missing "bubbles" array');
  checkNamespaces(track);
  return { track, contents };
}

/** Keep the exact input alongside the track. Legacy conversion can assign IDs in memory. */
export function readTrack(file: string): { track: Track; contents: string } {
  const { track, contents } = readStoredTrack(file);
  const loaded = readLegacyGit(readOldFields(track));
  versions.set(loaded, { file, contents });
  return { track: loaded, contents };
}

export function loadTrack(file: string): Track {
  return readTrack(file).track;
}

export function serializeTrack(track: Track): string {
  checkNamespaces(track);
  return JSON.stringify(track, null, 2) + '\n';
}

/** A new track expects an absent file. A replacement needs the exact version read. */
export function checkVersion(lock: WorkspaceLock, file: string, before: string | undefined): void {
  lock.assertHeld(file);
  const actual = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined;
  if (actual !== before) {
    const name = path.basename(file, '.json');
    throw new Error(`track "${name}" changed since it was read — run show and check bubble numbers before retrying`);
  }
}

/** Replace one whole file under the operation's lock. */
export function replaceTrackFile(lock: WorkspaceLock, file: string, contents: string): void {
  lock.assertHeld(file);
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, contents, 'utf8');
  fs.renameSync(tmp, file);
}

/** Immutable proposals pass the original text explicitly. In-place edits use their last read or save. */
export function saveLockedTrack(lock: WorkspaceLock, file: string, track: Track, before?: string): void {
  const contents = serializeTrack(track);
  const version = versions.get(track);
  const expected = before ?? (version?.file === file ? version.contents : undefined);
  checkVersion(lock, file, expected);
  replaceTrackFile(lock, file, contents);
  versions.set(track, { file, contents });
}

/** Standalone saves own their lock for the duration of the write. */
export function saveTrack(file: string, track: Track, before?: string): void {
  using lock = WorkspaceLock.acquire(path.dirname(file));
  saveLockedTrack(lock, file, track, before);
}

// All of it together: the current track, loaded.

/** Current track: null (none), { file, name, bubblesDir, error } (unreadable), or { file, name, bubblesDir, track }. */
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
