// Abilities: skill-like workflows a human applies to the active bubble or track with /bubble:<name>.
// Layout: <name>.md in .bubble-tracks/abilities/ (project) and ~/.bubble-tracks/abilities/ (user);
// the project one wins on a name clash. Each file: a --- frontmatter block (name, description,
// type: bubble | track), then a free-text body, the workflow the agent runs once.

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as store from './store.js';
import { ErrorsAbilities } from './errors/abilities.errors.js';
import { MessageWriterService } from './message-protocol/index.js';

export type AbilityType = 'bubble' | 'track';

export interface Ability {
  name: string;
  description: string;
  type: AbilityType;
  body: string;
  file: string;
}

/** One ability file: the ability, or why it can't be used. */
export interface AbilityEntry {
  name: string;
  file: string;
  ability?: Ability;
  problem?: string;
}

export const ABILITY_DIR = 'abilities';
export const ABILITY_TYPES: AbilityType[] = ['bubble', 'track'];
const NAME_RE = /^[A-Za-z0-9_-]+$/;

// Where abilities live.

/** The ability folders, lowest precedence first: the user's, then the project's. */
export function abilityDirs(dir: string): string[] {
  // process.env rather than node:os, so the demo's sandbox (node:fs and node:path only) can run it.
  const home = process.env.HOME || process.env.USERPROFILE;
  const bubblesDir = store.findBubblesDir(dir);
  const dirs = [home && path.join(home, store.TRACK_DIR, ABILITY_DIR), bubblesDir && path.join(bubblesDir, ABILITY_DIR)];
  return [...new Set(dirs.filter((d): d is string => !!d))];
}

// Reading one file.

/** `key: value` lines into a record; split at the first colon, lines without one are skipped. */
function readMeta(lines: string[]): Record<string, string> {
  const meta: Record<string, string> = {};
  for (const line of lines) {
    const colon = line.indexOf(':');
    if (colon > 0) meta[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
  return meta;
}

/** The --- frontmatter block and the body below it; throws when there is no block. */
function splitFrontmatter(text: string): { meta: Record<string, string>; body: string } {
  const lines = text.split(/\r?\n/);
  const end = lines.findIndex((line, i) => i > 0 && line.trim() === '---');
  if (lines[0]?.trim() !== '---' || end < 0) {
    MessageWriterService.throwError(ErrorsAbilities.ERROR_ABILITY_FRONTMATTER_MISSING);
  }
  return { meta: readMeta(lines.slice(1, end)), body: lines.slice(end + 1).join('\n').trim() };
}

/**
 * Read one ability definition from Markdown.
 *
 * @param text Complete file contents with frontmatter delimited by `---` and a workflow body.
 * @param file Source path for the result. Its basename supplies the default ability name.
 * @returns Metadata, workflow body and file path.
 * @throws If the definition is missing required content or contains an invalid name or type.
 */
export function parseAbility(text: string, file: string): Ability {
  const { meta, body } = splitFrontmatter(text);
  const name = meta.name || path.basename(file, '.md');
  if (!NAME_RE.test(name)) {
    MessageWriterService.throwError(ErrorsAbilities.ERROR_ABILITY_NAME_INVALID(name));
  }
  const type = meta.type as AbilityType;
  if (!ABILITY_TYPES.includes(type)) {
    MessageWriterService.throwError(ErrorsAbilities.ERROR_ABILITY_TYPE_INVALID(meta.type, ABILITY_TYPES));
  }
  if (!body) {
    MessageWriterService.throwError(ErrorsAbilities.ERROR_ABILITY_BODY_MISSING);
  }
  return { name, description: meta.description || '', type, body, file };
}

// All of them together.

/** The .md files in an ability folder, sorted, as full paths; none when the folder doesn't exist. */
function abilityFiles(folder: string): string[] {
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder).filter((f) => f.endsWith('.md')).sort().map((f) => path.join(folder, f));
}

/** Every ability visible from `dir`, by name, sorted; a project file hides a user file of the same name. */
export function listAbilities(dir: string): AbilityEntry[] {
  const byName = new Map<string, AbilityEntry>();
  for (const folder of abilityDirs(dir)) {
    for (const file of abilityFiles(folder)) {
      let entry: AbilityEntry;
      try {
        const ability = parseAbility(fs.readFileSync(file, 'utf8'), file);
        entry = { name: ability.name, file, ability };
      } catch (err) {
        entry = { name: path.basename(file, '.md'), file, problem: (err as Error).message };
      }
      byName.set(entry.name, entry);
    }
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Resolve a workflow by name, giving project definitions precedence over user definitions.
 *
 * @param dir Project directory or subdirectory from which to search.
 * @param name Exact ability name without the `bubble:` prefix.
 * @returns The parsed definition and its source file.
 * @throws If the selected ability is missing or malformed.
 */
export function findAbility(dir: string, name: string): Ability {
  const entries = listAbilities(dir);
  const entry = entries.find((e) => e.name === name);
  if (!entry) {
    const known = entries.map((e) => e.name);
    const where = abilityDirs(dir).join(', ');
    MessageWriterService.throwError(ErrorsAbilities.ERROR_ABILITY_NOT_FOUND(name, known, where));
  }
  if (!entry.ability) {
    MessageWriterService.throwError(ErrorsAbilities.ERROR_ABILITY_BROKEN(name, entry.file, entry.problem));
  }
  return entry.ability;
}
