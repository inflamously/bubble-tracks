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
export { OWNERS } from './ownership.js';
export { TITLE_GUIDANCE } from './rename.js';
/**
 * Operations on in-memory tracks. The caller saves the result.
 * `add`, `move`, `moveTo` and `remove` propose changes on copies for extension review.
 * Other edits mutate their inputs. Bubble positions start at 1 and can change when bubbles move.
 */
export const ops = {
    /** Propose an append or insert at `options.at` (one-based). Use `{ fog: true, why }` for fog. */
    add,
    /** Mark the active bubble, position N or range N:M as fog. A new mark discards the prediction. */
    fog,
    /** Read the next step for a fog bubble, taking any saved prediction first. */
    fogStage,
    /** Set `predict` or `research` and clear any old prediction. */
    setFogMark,
    /** Propose a title for a fog bubble while it awaits human approval. */
    setPrediction,
    /** Record what is unclear about the fog, or pass `-` to clear the reason. */
    setWhy,
    /** Keep the human's words on a fog bubble, or pass `-` to clear them. */
    setAnswer,
    /** Turn fog into a todo. Omit the title to accept the prediction. */
    fill,
    /** Change a planned bubble's title. For fog, use {@link fill}. */
    rename,
    /** Change the track's display title while keeping its filename. */
    setTitle,
    /** Get a title length warning or an empty string. */
    titleNote,
    /** Pass text to append, `M text` to replace, `M -` to drop one or `-` to clear. Edits to existing notes require `force`. */
    hint,
    /** Set comma-separated places or clear with `-`. Changes to an existing boundary require `force`. */
    setBoundary,
    /** Check one-based positions for todo bubbles with no boundary. */
    missingBoundaryWarning,
    /** Append research with its source. Use `M -` to drop one finding or `-` to clear all. */
    finding,
    /** Propose removing N or N:M and update references on the copy. */
    remove,
    /** Propose moving N or N:M to a one-based start position in the final order. */
    move,
    /** Propose moving N or N:M across tracks. Returns both copies and their ID mapping. */
    moveTo,
    /** Replace the complete resume note and timestamp, or clear both with `-`. */
    setHandoff,
    /** Set the goal once. Rewording requires `force`. */
    setGoal,
    /** Append a rule to the track's guard list. */
    addGuard,
    /** Replace guard N in place, counting from 1. */
    rewriteGuard,
    /** Remove guard N, counting from 1. */
    dropGuard,
    /** List existing guards in an error unless `force` confirms removal. */
    dropAllGuards,
    /** Set the track mode to `agent`, `user` or `hybrid`. Hybrid is permanent. */
    setOwnership,
    /** Format the track's ownership mode and responsibilities. */
    describeOwnership,
    /** Assign `user`, `user+agent` or `agent` to the active bubble, N or N:M. */
    own,
    /** Build the three ownership choices for a one-based bubble position. */
    ownerChoices,
    /** Link an unfinished bubble to the relative path of a fork it must wait for. */
    markFork,
    /** Append a relative side track path without blocking the source bubble. */
    markDiverge,
    /** Mark the first unfinished bubble done in memory. Fog blocks completion. */
    done,
    /** Activate a nonempty draft after human approval and report missing boundaries. */
    approve,
};
//# sourceMappingURL=index.js.map