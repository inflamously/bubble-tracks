// One pending move per workspace. Replay the validated tracks without rerunning the operation or its hooks.

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Track } from '../model.js';
import { checkName, saveTrack, serializeTrack, trackPath } from '../store.js';
import { withTransferLock } from './lock.js';

interface Change {
  name: string;
  before: string;
  after: Track;
}

interface Transfer {
  source: Change;
  target: Change;
}

interface Replacement extends Change {
  file: string;
  intended: string;
  countChange: number;
}

const JOURNAL = 'transfer.json';

/** Derive paths from local track names and validate the proposed namespaces before any write. */
function prepare(dir: string, change: Change): Replacement {
  if (typeof change?.name !== 'string' || typeof change.before !== 'string' || !Array.isArray(change.after?.bubbles)) {
    throw new Error('invalid transfer journal entry');
  }
  checkName(change.name);
  for (const bubble of change.after.bubbles) {
    if (typeof bubble?.title !== 'string' || !['todo', 'active', 'fog', 'done'].includes(bubble.state)) {
      throw new Error('invalid bubble in transfer journal');
    }
  }
  const before = JSON.parse(change.before);
  if (!Array.isArray(before?.bubbles)) {
    throw new Error('invalid original track in transfer journal');
  }
  return {
    ...change,
    file: trackPath(dir, change.name),
    intended: serializeTrack(change.after),
    countChange: change.after.bubbles.length - before.bubbles.length,
  };
}

function prepareTransfer(dir: string, transfer: Transfer) {
  const source = prepare(dir, transfer.source);
  const target = prepare(dir, transfer.target);
  if (source.name.toLowerCase() === target.name.toLowerCase() || target.countChange < 1 || target.countChange !== -source.countChange) {
    throw new Error('invalid transfer journal — expected a move between two tracks');
  }
  return { source, target };
}

/** A pending track must still match its original. A completed one must match the exact proposal. */
function isSaved(change: Replacement): boolean {
  const contents = fs.readFileSync(change.file, 'utf8');
  if (contents === change.intended) {
    return true;
  }
  if (contents === change.before) {
    return false;
  }
  throw new Error(`track "${change.name}" changed during the move — refusing to overwrite it`);
}

/** Keep the journal until both replacements succeed, even if recovery itself is interrupted. */
function finishTransfer(journal: string, source: Replacement, target: Replacement): void {
  const sourceSaved = isSaved(source);
  if (!isSaved(target)) {
    saveTrack(target.file, target.after);
  }
  // Check again between replacements. Never remove the original without its copy.
  if (!isSaved(target)) {
    throw new Error(`track "${target.name}" reverted during the move`);
  }
  if (!sourceSaved && !isSaved(source)) {
    saveTrack(source.file, source.after);
  }
  fs.unlinkSync(journal);
}

/** Publish a complete record before the first track replacement. */
export function saveTransfer(dir: string, transfer: Transfer): void {
  const privateDir = path.join(dir, '.private');
  const journal = path.join(privateDir, JOURNAL);
  fs.mkdirSync(privateDir, { recursive: true });
  withTransferLock(privateDir, () => {
    if (fs.existsSync(journal)) {
      throw new Error('a transfer is pending — run show to recover it');
    }
    const { source, target } = prepareTransfer(dir, transfer);
    if (isSaved(source) || isSaved(target)) {
      throw new Error('this move was already applied — run show to check bubble numbers');
    }

    // An interruption before publication can leave an incomplete temp file.
    const tmp = `${journal}.tmp`;
    if (fs.existsSync(tmp)) {
      fs.unlinkSync(tmp);
    }
    fs.writeFileSync(tmp, JSON.stringify(transfer), { flag: 'wx', mode: 0o600, flush: true });
    fs.renameSync(tmp, journal);
    finishTransfer(journal, source, target);
  });
}

/** Run before a CLI command loads its tracks, including commands run from a subdirectory. */
export function recoverTransfer(dir: string): string | undefined {
  const journal = path.join(dir, '.private', JOURNAL);
  if (!fs.existsSync(journal)) {
    return;
  }
  return withTransferLock(path.dirname(journal), () => {
    if (!fs.existsSync(journal)) {
      return;
    }
    try {
      const transfer: Transfer = JSON.parse(fs.readFileSync(journal, 'utf8'));
      const { source, target } = prepareTransfer(dir, transfer);
      finishTransfer(journal, source, target);
      return `recovered interrupted move from "${source.name}" to "${target.name}"`;
    } catch (error) {
      throw new Error(`cannot recover ${journal} — ${(error as Error).message}`);
    }
  });
}
