// Load the current track or a named track without switching between them.

import * as fs from 'node:fs';
import * as lib from '../index.js';

export type LoadedTrack = lib.Found & { track: lib.Track; contents: string };

export function currentTrack(dir: string): LoadedTrack {
  const found = lib.findTrack(dir);
  if (!found) {
    const bubblesDir = lib.findBubblesDir(dir);
    const names = bubblesDir ? lib.listTracks(bubblesDir) : [];
    if (!bubblesDir || !names.length) throw new Error(`no bubble track found from ${dir} — start one with: switch <name>`);
    throw new Error(`current track "${lib.currentName(bubblesDir)}" not found — use: switch <name> (tracks: ${names.join(', ')})`);
  }
  if (!found.track) throw new Error(`invalid ${found.file}: ${found.error}`);
  return found as LoadedTrack;
}

/** The --to track must already exist. */
export function namedTrack(dir: string, name: string): LoadedTrack {
  lib.checkName(name);
  const bubblesDir = lib.findBubblesDir(dir);
  const file = bubblesDir && lib.trackPath(bubblesDir, name);
  if (!bubblesDir || !file || !fs.existsSync(file)) throw new Error(`no track "${name}" — create it first: create ${name}`);
  try {
    return { file, name, bubblesDir, ...lib.readTrack(file) };
  } catch (err) {
    throw new Error(`invalid ${file}: ${(err as Error).message}`);
  }
}

export function closedError(name: string): Error {
  return new Error(`track "${name}" is closed (read-only) — fork, diverge or switch to keep working`);
}
