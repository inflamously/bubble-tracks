// Public track operations. add, move, moveTo and remove return proposals for the registry.

import { add } from './add.js';
import { fog, fogStage, setFogMark, setPrediction, setWhy, setAnswer, fill } from './fog.js';
import { rename, setTitle, titleNote } from './rename.js';
import { hint } from './hint.js';
import { setBoundary, missingBoundaryWarning } from './boundary.js';
import { finding } from './finding.js';
import { remove } from './remove.js';
import { move, moveTo } from './move.js';
import { setHandoff } from './handoff.js';
import { setGoal } from './goal.js';
import { addGuard, rewriteGuard, dropGuard, dropAllGuards } from './guard.js';
import { setOwnership, describeOwnership, own, ownerChoices } from './ownership.js';
import { markFork, markDiverge } from './mark.js';
import { done } from './done.js';
import { approve } from './draft.js';

export type { AddResult } from './add.js';
export type { FogStage } from './fog.js';
export type { BubbleTransfer } from './move.js';
export { OWNERS, type Owner } from './ownership.js';
export { TITLE_GUIDANCE } from './rename.js';

export const ops = {
  add,
  fog, fogStage, setFogMark, setPrediction, setWhy, setAnswer, fill,
  rename, setTitle, titleNote,
  hint,
  setBoundary, missingBoundaryWarning,
  finding,
  remove,
  move, moveTo,
  setHandoff,
  setGoal,
  addGuard, rewriteGuard, dropGuard, dropAllGuards,
  setOwnership, describeOwnership, own, ownerChoices,
  markFork, markDiverge,
  done,
  approve,
} as const;
