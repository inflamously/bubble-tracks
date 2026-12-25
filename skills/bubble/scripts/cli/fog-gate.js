// Fog gate — pre-tool hook shared by Claude Code (PreToolUse), Codex CLI (PreToolUse/apply_patch)
// and Gemini CLI (BeforeTool). Blocks file edits while the track is a draft, the active bubble is fog, or it is the human's to do,
// and hand edits to the track files at any time: only the CLI writes those.
// Exit 2 + stderr = block (all three agents). Fails open on any internal error. Never writes stdout.
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as lib from '../lib/index.js';
import { readStdinJson, resolveRoot, extractTargetPaths, isInsideBubblesDir, isTrackFile, isBrokenJson } from '../lib/hooks/index.js';
/** The CLI, next to this hook: what a refused hand edit is pointed to. */
const CLI = fileURLToPath(new URL('./bubble.js', import.meta.url));
/** What the agent does next at the active fog: the same stages, in the same order, as the line `show` prints. */
function fogNextStep(fog) {
    switch (lib.fogStage(fog)) {
        case 'predicted':
            return `The agent's prediction "${fog.prediction}" waits for the human: bubble fill accepts it, or bubble fill N <title> rewrites it.`;
        case 'predict':
            return 'It waits for predict: run bubble predict, show the human the result, and wait for their content or approval.';
        case 'research':
            return 'It waits for research: run bubble research, show the human the findings, then ask for a reply again.';
        case 'researched':
            return ('Its research is finished: show the human the findings and ask for a reply: their idea (bubble fill), what they know so far ' +
                "(bubble answer), or bubble next N predict. Don't research again unless they ask.");
        case 'answered':
            return 'The human said what they know so far: read the code, ask them a few questions one at a time, then store your proposal: bubble predict N <title>.';
        case 'unplanned':
            return `Ask the human for their idea (bubble fill) or what they know so far (bubble answer), or to mark what it waits for (${lib.MARKS.map((word) => `bubble next N ${word}`).join(', ')}).`;
    }
}
async function main() {
    const input = await readStdinJson();
    const root = resolveRoot(input);
    const bubblesDir = lib.findBubblesDir(root);
    if (!bubblesDir)
        return 0;
    const targets = extractTargetPaths(input, root);
    // Track file gate: a track changes only through the CLI, whatever its state, open or closed.
    // A track file that no longer parses is let through: the CLI can't load it, so a hand edit is the repair.
    const byHand = targets.filter((f) => isTrackFile(f, bubblesDir) && !isBrokenJson(f));
    if (byHand.length) {
        const names = byHand.map((f) => `"${path.basename(f)}"`).join(', ');
        process.stderr.write(`${names} ${byHand.length > 1 ? 'are track files' : 'is a track file'} — don't edit ${byHand.length > 1 ? 'them' : 'it'} by hand. ` +
            `Change the track through the CLI: node "${CLI}" <command> (try: help)\n`);
        return 2;
    }
    const found = lib.findTrack(root);
    // a closed track is an archive: it gates nothing else
    if (!found || !found.track || found.track.closed)
        return 0;
    // The rest of the plan folder (abilities/) is always open, also at fog.
    if (targets.length && targets.every((f) => isInsideBubblesDir(f, found.file)))
        return 0;
    // Draft gate: the plan isn't approved yet, so no work starts, whatever its first bubble is.
    if (found.track.draft) {
        process.stderr.write(`Track "${found.name}" is a draft — the human hasn't approved the plan yet. ` +
            `Show it (bubble show), change it with them, and run bubble approve only on their go.\n`);
        return 2;
    }
    const active = lib.activeBubble(found.track);
    if (!active)
        return 0;
    if (active.state === 'fog') {
        process.stderr.write(`Active bubble "${active.title}" is unplanned — plan it with the user first (bubble fill). ` +
            `Do not plan fog yourself. ${fogNextStep(active)}\n`);
        return 2;
    }
    // Ownership gate: the human does this bubble's work, so the agent's edits wait until they hand it back.
    if (lib.bubbleAssignedToHuman(found.track, active)) {
        process.stderr.write(`Active bubble "${active.title}" is the human's to do — don't do its work yourself. ` +
            `Hint from the project: where it stands (its exact place), the steps, what to check. ` +
            `Check the work once they say it's done. Only the human hands it to you: bubble own -\n`);
        return 2;
    }
    return 0;
}
main()
    .then((code) => process.exit(code))
    .catch(() => process.exit(0));
