// Opt-in Git identity. Track startup can suggest enablement. Only git enable opts in.

import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Bubble, Track } from '../model.js';

const GIT_DIR_PREFIX = 'gitdir: ';

/** A linked worktree's .git file contains one line, e.g. "gitdir: ../main/.git/worktrees/docs". */
function pointsToGitDirectory(marker: string): boolean {
  const contents = fs.readFileSync(marker, 'utf8');
  const line = contents.trim();
  if (!line.startsWith(GIT_DIR_PREFIX)) {
    return false;
  }

  const directory = line.slice(GIT_DIR_PREFIX.length);
  if (directory.includes('\n') || directory.includes('\r')) {
    return false;
  }

  // Relative paths start at the folder containing the .git file.
  const gitDir = path.resolve(path.dirname(marker), directory);
  if (!fs.existsSync(gitDir)) {
    return false;
  }

  return fs.statSync(gitDir).isDirectory();
}

/** Search from the track's project, even when the command ran in a nested checkout. */
function inWorkTree(dir: string): boolean {
  for (;;) {
    const marker = path.join(dir, '.git');
    if (fs.existsSync(marker)) {
      const stat = fs.statSync(marker);
      if (stat.isDirectory()) {
        return true;
      }
      if (!stat.isFile()) {
        return false;
      }

      return pointsToGitDirectory(marker);
    }

    const parent = path.dirname(dir);
    if (parent === dir) {
      return false;
    }

    dir = parent;
  }
}

/** A missing or unreadable Git marker must never interrupt a track command. */
export function shouldSuggestGit(track: Readonly<Track>, bubblesDir: string): boolean {
  if (track.git || track.closed || track.draft) {
    return false;
  }

  try {
    return inWorkTree(path.dirname(bubblesDir));
  } catch {
    return false;
  }
}

function withUuid(bubble: Readonly<Bubble>): Bubble {
  if (bubble.uuid != null) {
    return { ...bubble };
  }

  return { ...bubble, uuid: randomUUID() };
}

/** Prepare a new or transferred bubble without changing the source. */
export function bubbleForTrack(track: Readonly<Track>, bubble: Readonly<Bubble>): Bubble {
  if (track.git) {
    return withUuid(bubble);
  }

  const { uuid, ...ordinary } = bubble;
  return ordinary;
}

/** Return the original track when there is nothing to save. */
export function enableGit(track: Readonly<Track>, bubblesDir: string): Track {
  if (!inWorkTree(path.dirname(bubblesDir))) {
    throw new Error('git enable needs a Git working tree for this track');
  }

  if (track.git && track.bubbles.every(bubble => bubble.uuid != null)) {
    return track;
  }

  const bubbles = track.bubbles.map(withUuid);
  return { ...track, git: true, bubbles };
}
