// Installer I/O: repo paths, adapter templates, and writes that honour --dry-run.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

/** This compiles to skill-install/io.js, one level below the repo root. */
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.join(__dirname, '..');
export const SKILL_SRC = path.join(REPO, 'skills', 'bubble');
const ADAPTERS = path.join(REPO, 'adapters');

/** Print one installer progress message, including during dry runs. */
export function log(msg: string): void {
  console.log(msg);
}

/** Forward slashes work for node on Windows too, and avoid escaping trouble in JSON/TOML/shell. */
export function slash(p: string): string {
  return p.split(path.sep).join('/');
}

/** Build a Node command with a quoted script path and forward slashes for agent settings. */
export function nodeCmd(script: string): string {
  return `node "${slash(script)}"`;
}

/** The file's text, or null if it doesn't exist. */
export function readText(file: string): string | null {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
}

/**
 * Fill an adapter template while preserving unknown placeholders.
 *
 * @param name File path relative to the repository's `adapters` directory.
 * @param vars Substitution values keyed by the name inside each `{{KEY}}` placeholder.
 * @returns Expanded UTF-8 text. The caller handles any quoting needed by the destination format.
 */
export function template(name: string, vars: Record<string, string>): string {
  return fs.readFileSync(path.join(ADAPTERS, name), 'utf8').replace(/\{\{(\w+)\}\}/g, (m, key) => vars[key] ?? m);
}

export interface Writer {
  dryRun: boolean;
  /** Write `content` if it changed, keeping the old file as `.bak`. */
  file(file: string, content: string): void;
  /** Write indented JSON with a trailing newline using the same backup policy as `file`. */
  json(file: string, obj: unknown): void;
}

/**
 * Create a writer for text and formatted JSON. Changed files get a sibling `.bak` copy before replacement.
 *
 * @param dryRun When true, compare and report changes without creating files, backups or directories.
 * @returns A writer shared by the install adapters. Identical contents leave the file untouched.
 */
export function createWriter(dryRun: boolean): Writer {
  function file(target: string, content: string): void {
    const old = readText(target);
    if (old === content) return log(`  = unchanged  ${target}`);
    if (dryRun) return log(`  ~ would write ${target}`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (old !== null) fs.writeFileSync(`${target}.bak`, old, 'utf8');
    fs.writeFileSync(target, content, 'utf8');
    log(old === null ? `  + created  ${target}` : `  ~ updated  ${target} (backup: .bak)`);
  }
  return { dryRun, file, json: (f, obj) => file(f, JSON.stringify(obj, null, 2) + '\n') };
}
