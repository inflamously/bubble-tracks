// Errors when changing the track mode or assigning individual bubbles.

import type { Bubble, Ownership } from '../model.js';
import { CONFIRM_FORCE, doneBubbles } from './shared.js';

const NEW_TRACK = 'a different mode is a new track: diverge <name>';

export const ErrorsOwnership = {
  ERROR_UNKNOWN_MODE: (mode: string, modes: readonly string[]) =>
    `unknown ownership "${mode}" (use: ${modes.join(', ')})`,
  ERROR_UNKNOWN_OWNER: (owner: string, owners: readonly string[]) =>
    `unknown owner "${owner}" (use: ${owners.join(', ')})`,
  ERROR_HYBRID_LOCKED: `a hybrid track stays hybrid — own N and own N - move single bubbles; ${NEW_TRACK}`,
  ERROR_OWNERSHIP_LOCKED: (mode: Ownership) =>
    `ownership is locked at ${mode} since the first done — only hybrid is still open; ${NEW_TRACK}`,
  ERROR_OWNER_DONE: (finished: readonly Bubble[]) => `${doneBubbles(finished)} — a done bubble keeps its owner`,
  ERROR_HYBRID_CONFIRM: (mode: Ownership) =>
    `this turns the ${mode} track hybrid for good (a hybrid track stays hybrid) — ${CONFIRM_FORCE}`,
  ERROR_ALREADY_OWNED: {
    user: "every bubble on a user track is the human's already — own N - hands one to the agent",
    agent: "every bubble on an agent track is the agent's already — own N takes one for the human",
  },
} as const;
