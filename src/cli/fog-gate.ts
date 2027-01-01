// Fog gate — pre-tool hook shared by Claude Code (PreToolUse), Codex CLI (PreToolUse/apply_patch)
// and Gemini CLI (BeforeTool). Blocks file edits while the track is a draft, or the active bubble is fog, has no owner yet, or is the human's to do,
// and hand edits to the track files at any time: only the CLI writes those.
// Exit 2 + stderr = block (all three agents). Fails open on any internal error. Never writes stdout.

import * as path from 'node:path';
import {fileURLToPath} from 'node:url';
import * as lib from '../lib/index.js';
import * as store from '../lib/store.js';
import {
    readStdinJson,
    resolveRoot,
    extractTargetPaths,
    isInsideBubblesDir,
    isTrackFile,
    isBrokenJson,
    type HookInput
} from '../lib/hooks/index.js';

/** The CLI, next to this hook: what a refused hand edit is pointed to. */
const CLI = fileURLToPath(new URL('./bubble.js', import.meta.url));

/** What the agent does next at the active fog: the same stages, in the same order, as the line `show` prints. */
function fogNextStep(fog: lib.Bubble): string {
    switch (lib.ops.fogStage(fog)) {
        case 'predicted':
            return `The agent's prediction "${fog.prediction}" waits for the human: bubble fill accepts it, or bubble fill N <title> rewrites it.`;
        case 'predict':
            return 'It waits for predict: run bubble predict, show the human the result, and wait for their content or approval.';
        case 'research':
            return 'It waits for research: run bubble research, show the human the findings, then ask for a reply again.';
        case 'researched':
            return (
                'Its research is finished: show the human the findings and ask for a reply: their idea (bubble fill), what they know so far ' +
                "(bubble answer), or bubble next N predict. Don't research again unless they ask."
            );
        case 'answered':
            return 'The human said what they know so far: read the code, ask them a few questions one at a time, then store your proposal: bubble predict N <title>.';
        case 'unplanned':
            return `Ask the human for their idea (bubble fill) or what they know so far (bubble answer), or to mark what it waits for (${lib.MARKS.map((word) => `bubble next N ${word}`).join(', ')}).`;
    }
}

/** Track file gate: a track changes only through the CLI, whatever its state, open or closed.
 *  A track file that no longer parses is let through: the CLI can't load it, so a hand edit is the repair. */
function refuseHandEdit(targets: string[], bubblesDir: string): string | null {
    const byHand = targets.filter((file) => isTrackFile(file, bubblesDir) && !isBrokenJson(file));
    if (!byHand.length) {
        return null;
    }
    const names = byHand.map((file) => `"${path.basename(file)}"`).join(', ');
    const [are, them] = byHand.length > 1 ? ['are track files', 'them'] : ['is a track file', 'it'];
    return `${names} ${are} — don't edit ${them} by hand. Change the track through the CLI: node "${CLI}" <command> (try: help)`;
}

/** Draft gate: the plan isn't approved yet, so no work starts, whatever its first bubble is. */
function answerRefuseDraft(name: string): string {
    return (
        `Track "${name}" is a draft — the human hasn't approved the plan yet. ` +
        `Show it (bubble show), change it with them, and run bubble approve only on their go.`
    );
}

/** Fog gate: the human plans this bubble before any work on it starts. */
function answerRefuseFog(fog: lib.Bubble): string {
    return (
        `Active bubble "${fog.title}" is unplanned — plan it with the user first (bubble fill). ` +
        `Do not plan fog yourself. ${fogNextStep(fog)}`
    );
}

/** Owner gate: nobody has chosen who does this bubble, so no work on it starts. */
function answerRefuseWithoutOwner(bubble: lib.Bubble, position: number): string {
    return (
        `Active bubble "${bubble.title}" has no owner yet — ask the human how to work on it, and store their answer with bubble own. ` +
        `Don't choose for them. ${lib.ops.ownerChoices(position).join('; ')}`
    );
}

/** Ownership gate: the human does this bubble's work, so the agent's edits wait until they hand it back. */
function answerRefuseHumanWork(bubble: lib.Bubble): string {
    return (
        `Active bubble "${bubble.title}" is the human's to do — don't do its work yourself. ` +
        `Hint from the project: where it stands (its exact place), the steps, what to check. ` +
        `Check the work once they say it's done. Only the human hands it to you: bubble own -`
    );
}

/** Why the current track lets no project work start now, or null when it does. */
function refuseWork(name: string, track: lib.Track): string | null {
    if (track.draft) {
        return answerRefuseDraft(name);
    }

    const active = lib.activeBubble(track);
    if (!active) {
        return null;
    }

    if (active.state === 'fog') {
        return answerRefuseFog(active);
    }

    if (lib.waitsForOwner(track, active)) {
        return answerRefuseWithoutOwner(active, lib.activeIndex(track) + 1);
    }

    if (lib.bubbleAssignedToHuman(track, active)) {
        return answerRefuseHumanWork(active);
    }

    return null;
}

/** Why this edit is blocked, or null when it may go ahead. */
function refuseEdit(input: HookInput): string | null {
    const root = resolveRoot(input);
    const bubblesDir = store.findBubblesDir(root);
    if (!bubblesDir) {
        return null;
    }

    const targets = extractTargetPaths(input, root);
    const handEdit = refuseHandEdit(targets, bubblesDir);
    if (handEdit) {
        return handEdit;
    }

    const found = store.findTrack(root);
    // a closed track is an archive: it gates nothing else
    if (!found?.track || found.track.closed) {
        return null;
    }

    // The rest of the plan folder (abilities/) is always open, also at fog.
    if (targets.length && targets.every((file) => isInsideBubblesDir(file, found.file))) {
        return null;
    }

    return refuseWork(found.name, found.track);
}

/** Read a hook request from stdin. Return 0 to allow the edit or 2 after explaining a refusal on stderr. */
async function main(): Promise<number> {
    const refusal = refuseEdit(await readStdinJson());
    if (!refusal) {
        return 0;
    }
    process.stderr.write(`${refusal}\n`);
    return 2;
}

main()
    .then((code) => process.exit(code))
    .catch(() => process.exit(0));
