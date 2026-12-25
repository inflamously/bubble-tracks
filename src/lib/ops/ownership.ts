// Who does the bubbles' work: the track's ownership mode (switch or create --ownership), and on a hybrid
// track the bubbles the human picked (own). A hybrid track stays hybrid for good, so its picks are never lost.
// Agent and user swap freely until the first bubble is popped; after that they only move into hybrid.

import { OWNERSHIPS, ownershipOf, resolve, resolveRange, startingOwner, type Addr, type Bubble, type BubbleOwnership, type Ownership, type Track } from '../model.js';

export type Owner = Exclude<BubbleOwnership, null>;

const WHO: Record<Ownership, string> = {
  agent: "the agent does every bubble's work",
  hybrid: 'the human does the bubbles they pick, delegates the rest to an agent while the agent reviews human artifacts and applies the rest',
  user: "the human does every bubble's work; the agent hints and checks it",
};

/** What the human can choose for a bubble, as `own` takes it. */
export const OWNERS: readonly Owner[] = ['user', 'user+agent', 'agent'];

const OWNER_SAYS: Record<Owner, string> = {
  user: "the human's to do",
  'user+agent': 'shared: the human drives, the agent works with them',
  agent: "the agent's to do",
};

const ALREADY: Record<Exclude<Ownership, 'hybrid'>, string> = {
  user: "every bubble on a user track is the human's already — own N - hands one to the agent",
  agent: "every bubble on an agent track is the agent's already — own N takes one for the human",
};

const NEW_TRACK = 'a different mode is a new track: diverge <name>';

/** The track's ownership in one line: `ownership: hybrid — who does what`. */
export function describeOwnership(track: Track): string {
  const mode = ownershipOf(track);
  return `ownership: ${mode} — ${WHO[mode]}`;
}

function checkMode(mode: string): asserts mode is Ownership {
  if (!(OWNERSHIPS as readonly string[]).includes(mode)) throw new Error(`unknown ownership "${mode}" (use: ${OWNERSHIPS.join(', ')})`);
}

function checkOwner(owner: string): asserts owner is Owner {
  if (!(OWNERS as readonly string[]).includes(owner)) {
    throw new Error(`unknown owner "${owner}" (use: ${OWNERS.join(', ')})`);
  }
}

/** Hybrid is never left, walked or not. A walked track (one bubble done) only moves into hybrid:
 *  agent → hybrid ← user. Nothing forces another change. */
function checkLock(track: Track, mode: Ownership): void {
  const old = ownershipOf(track);
  if (mode === old || mode === 'hybrid') return;
  if (old === 'hybrid') throw new Error(`a hybrid track stays hybrid — own N and own N - move single bubbles; ${NEW_TRACK}`);
  const walked = track.bubbles.some((b) => b.state === 'done');
  if (walked) throw new Error(`ownership is locked at ${old} since the first done — only hybrid is still open; ${NEW_TRACK}`);
}

/** Give this owner to every bubble that has one. A fog nobody has taken stays without. */
function assignAll(track: Track, owner: BubbleOwnership): void {
  for (const bubble of track.bubbles) if (bubble.owner !== null) bubble.owner = owner;
}

/** Set the track's ownership mode. `agent` is the default, so it clears the field. */
export function setOwnership(track: Track, mode: string): string {
  checkMode(mode);
  checkLock(track, mode);
  const old = ownershipOf(track);
  // A track that turns hybrid keeps who had its bubbles, so none silently changes hands. Between agent and user, all of them move.
  if (mode === 'hybrid' && old !== 'hybrid') assignAll(track, startingOwner(track));
  if (mode === 'agent') delete track.ownership;
  else track.ownership = mode;
  if (mode !== 'hybrid') assignAll(track, startingOwner(track));
  const change = mode === old ? `stays ${mode}` : `${old} → ${mode}`;
  return `ownership ${change} — ${WHO[mode]}`;
}

// own: single bubbles on a hybrid track.

const names = (bubbles: Bubble[]) => bubbles.map((b) => `"${b.title}"`).join(', ');

/** The bubbles at N or N:M (omitted: the active one). A done bubble is refused: its work is over. */
function openBubbles(track: Track, spec: Addr): Bubble[] {
  const [from, to] = spec === undefined ? [resolve(track), resolve(track)] : resolveRange(track, spec);
  const picked = track.bubbles.slice(from, to + 1);
  const finished = picked.filter((b) => b.state === 'done');
  if (finished.length) throw new Error(`${names(finished)} ${finished.length > 1 ? 'are' : 'is'} done — a done bubble keeps its owner`);
  return picked;
}

/** Who has the bubbles now, plus the mode change when the track just turned hybrid. */
function ownMessage(picked: Bubble[], owner: Owner, switched: string): string {
  const are = picked.length > 1 ? 'are' : 'is';
  const message = `${names(picked)} ${are} ${OWNER_SAYS[owner]}`;
  return switched ? `${message}\n${switched}` : message;
}

/** Turning a track hybrid can't be undone, so `own` does it only with `force`: the human confirms first. */
function checkTurnsHybrid(mode: Ownership, force: boolean): void {
  if (force) return;
  throw new Error(`this turns the ${mode} track hybrid for good (a hybrid track stays hybrid) — confirm with the human, then re-run with --force`);
}

/** Store who does the bubbles' work: the human's choice. On a user or agent track every bubble has that owner already, and any other one turns the track hybrid, which needs `force`. */
export function own(track: Track, spec: Addr, owner: string, { force = false }: { force?: boolean } = {}): string {
  checkOwner(owner);
  const picked = openBubbles(track, spec);
  const mode = ownershipOf(track);
  let switched = '';
  if (mode !== 'hybrid') {
    if (owner === mode) {
      throw new Error(ALREADY[mode]);
    }
    checkTurnsHybrid(mode, force);
    switched = setOwnership(track, 'hybrid');
  }
  for (const bubble of picked) {
    bubble.owner = owner;
  }
  return ownMessage(picked, owner, switched);
}

/** The three ways to work on bubble N, each with the command that stores it: what the agent offers the human. */
export function ownerChoices(position: number): string[] {
  return [
    `Manual: the human does it, the agent helps on request — own ${position} user`,
    `Hybrid (pair): the human drives, the agent works with them — own ${position} user+agent`,
    `Agentic: the agent does all of it, the human reviews — own ${position} agent`,
  ];
}
