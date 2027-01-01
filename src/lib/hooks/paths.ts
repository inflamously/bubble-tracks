// Which files a pre-tool call is about to edit, and whether one is part of the plan itself.

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { HookInput } from './input.js';

const PATCH_PATH_REGEX = /^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (?<file>.+)$/gm;

/**
 * Collect file targets from direct tool fields and patch headers, including move destinations.
 *
 * @param input Pre-tool hook payload. Patch text can be in `command`, `input` or `patch`.
 * @param root Workspace directory for resolving relative paths.
 * @returns Absolute paths in discovery order, possibly repeated or empty.
 */
export function extractTargetPaths(input: HookInput, root: string): string[] {
  const ti = (input && input.tool_input) || {};
  const found: string[] = [];
  for (const key of ['file_path', 'path', 'notebook_path']) {
    const val = ti[key];
    if (typeof val === 'string' && val) found.push(val);
  }
  // Codex apply_patch: raw patch text (in `command`, or `input`/`patch` in some versions).
  for (const key of ['command', 'input', 'patch']) {
    const raw = ti[key];
    const val = Array.isArray(raw) ? raw.join('\n') : raw;
    if (typeof val !== 'string') continue;
    for (const match of val.matchAll(PATCH_PATH_REGEX)) {
      const file = match.groups?.file;
      if (file) found.push(file.trim());
    }
  }
  return found.map((p) => path.resolve(root, p));
}

/**
 * Check whether a target lies in the workspace's track directory.
 *
 * @param file Candidate path from the hook payload.
 * @param trackFile Path of the loaded track JSON file. Its parent defines the directory to check.
 * @returns True for the directory itself and its descendants.
 */
export function isInsideBubblesDir(file: string, trackFile: string): boolean {
  const bubblesDir = path.dirname(trackFile);
  const rel = path.relative(bubblesDir, file);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/**
 * Identify files reserved for CLI writes, ignoring case.
 *
 * @param file Candidate path from the hook payload.
 * @param bubblesDir Directory containing track files and the current pointer.
 * @returns True for `current` or a JSON file directly in that directory. Nested ability files are excluded.
 */
export function isTrackFile(file: string, bubblesDir: string): boolean {
  const rel = path.relative(bubblesDir, file).toLowerCase();
  if (rel === 'current') return true;
  return path.dirname(rel) === '.' && rel.endsWith('.json');
}

/** Return true on invalid JSON or a read failure other than a missing file. */
export function isBrokenJson(file: string): boolean {
  try {
    JSON.parse(fs.readFileSync(file, 'utf8'));
    return false;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code !== 'ENOENT';
  }
}
