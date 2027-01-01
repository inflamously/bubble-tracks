// What every agent adapter gets: the install base, the options, a writer, and the installed skill.

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { InstallOpts } from './args.js';
import { SKILL_SRC, log, createWriter, type Writer } from './io.js';

export interface Ctx {
  base: string;
  user: boolean;
  applyStatusline: boolean;
  write: Writer;
  /** Copy the self-contained skill folder into <base>/.agents (once per run); returns its installed dir. */
  installSkill(): string;
}

/** Resolve CLI, gate, status line and skill documentation paths inside a bubble skill directory. */
export const scriptsOf = (skillDir: string) => ({
  cli: path.join(skillDir, 'scripts', 'cli', 'bubble.js'),
  gate: path.join(skillDir, 'scripts', 'cli', 'fog-gate.js'),
  statusline: path.join(skillDir, 'scripts', 'cli', 'statusline.js'),
  skillMd: path.join(skillDir, 'SKILL.md'),
});

/**
 * Share installation paths, write policy and one skill copy across all selected adapters.
 *
 * @param opts Parsed installer flags, including dry run and status-line opt-in.
 * @param base Resolved project root or home directory for a user install.
 * @returns An adapter context that copies the skill at most once, on demand.
 */
export function createCtx(opts: InstallOpts, base: string): Ctx {
  const write = createWriter(!!opts.dryRun);
  const dest = path.join(base, '.agents', 'skills', 'bubble');
  let copied = path.resolve(dest) === path.resolve(SKILL_SRC);
  const installSkill = (): string => {
    if (copied) return dest;
    copied = true;
    if (write.dryRun) {
      log(`  ~ would copy skill -> ${dest}`);
      return dest;
    }
    fs.rmSync(dest, { recursive: true, force: true });
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.cpSync(SKILL_SRC, dest, { recursive: true });
    log(`  + skill      ${dest}`);
    return dest;
  };
  return { base, user: !!opts.user, applyStatusline: !!opts.applyStatusline, write, installSkill };
}
