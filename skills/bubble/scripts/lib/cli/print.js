// What `show` and every mutation print: the track line, the goal, the ownership (unless it is the agent's; and guards on switch, guard or a draft), the listing, the handoff note or closed line, the draft notice, the fog warning or the human's-bubble notice.
import * as lib from '../index.js';
import * as links from '../links/index.js';
/** The track's guards, numbered; nothing when it has none. */
export function printGuards(track, opts) {
    if (!track.guards || !track.guards.length)
        return;
    console.log(`${lib.symbolsFor(opts).guard} guards (before you act):`);
    track.guards.forEach((g, i) => console.log(`    ${i + 1}  ${g}`));
}
/**
 * Print the track saved at `file`; returns 3 when the active bubble is fog (the human has to plan it), else 0.
 * An active bubble that is the human's to do gets a notice and still returns 0: nothing is missing, the agent just keeps off.
 * Guards print only with `guards` (switch and the guard command); otherwise `guard show` lists them.
 * A draft prints as the proposal: always with its guards, nothing active, a draft notice, and 0.
 */
export function printTrack(file, track, opts, guards = false) {
    console.log(lib.render(track, opts));
    const { fork, side } = lib.SYMBOLS.unicode;
    if (track.parent)
        console.log(`${fork} fork of ${links.linkLabel(file, track.parent)} in ${track.parent.track}`);
    if (track.origin)
        console.log(`${side} diverged from ${links.linkLabel(file, track.origin)} in ${track.origin.track}`);
    if (track.goal)
        console.log(`${lib.symbolsFor(opts).goal} goal: ${track.goal}`);
    if (track.ownership)
        console.log(`${lib.symbolsFor(opts).owner} ${lib.describeOwnership(track)}`);
    if (guards || track.draft)
        printGuards(track, opts); // a draft is the proposal: its guards are part of it
    console.log('');
    console.log(lib.renderBubbleList(track, opts));
    if (track.closed) {
        console.log('');
        console.log(`${lib.SYMBOLS.unicode.lock} closed ${track.closed.at} — read-only; fork, diverge or switch to keep working`);
        return 0; // archived: nothing is active, so fog here never needs the human
    }
    if (track.handoff && track.handoff.note) {
        console.log('');
        console.log(`✎ handoff (${track.handoff.at}): ${track.handoff.note}`);
    }
    if (track.draft) {
        console.log('');
        console.log(`${lib.symbolsFor(opts).draft} draft — a proposal, not a track yet: project edits are blocked and done refuses. Change it with the human; on their go, run: approve`);
        return 0; // nothing is active on a draft, so its fog doesn't stop anything yet
    }
    const active = lib.activeBubble(track);
    if (active && active.state === 'fog') {
        console.log('');
        if (active.prediction) {
            console.log(`⚠ "${active.title}" is fog — the agent's prediction "${active.prediction}" waits for the human: accept it with fill, or rewrite it with fill N <title>.`);
        }
        else if (active.answer) {
            // a rough idea: the human's words are the start, and the agent works them out with the human before it predicts
            console.log(`⚠ "${active.title}" is fog — the human said what they know so far. Read the code, ask them a few questions one at a time, then store your proposal: predict N <title>.`);
        }
        else {
            console.log(`⚠ "${active.title}" is fog — the human plans it. Ask them for their idea (fill) or what they know so far (answer), or mark what it waits for: ${lib.MARKS.map((mark) => `next N ${mark}`).join(', ')}.`);
        }
        return 3;
    }
    if (active && lib.ownedByHuman(track, active)) {
        console.log('');
        console.log(`${lib.symbolsFor(opts).humanActive} "${active.title}" is the human's to do — don't do its work yourself. Hint from the project: where it stands (its exact place), the steps, what to check. Once they say it's done, check it, then run done.`);
    }
    return 0;
}
