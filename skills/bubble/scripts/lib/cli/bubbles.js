// Bubble-level commands: act on the current track (show, add, insert, remove, move, own, fog, fill, done, approve, ...),
// or with --to on another one (add, insert, hint, boundary write into it; move sends bubbles to it).
import * as fs from 'node:fs';
import * as lib from '../index.js';
import * as links from '../links/index.js';
import { isAddr, isRange, needAddr } from './args.js';
import { bubbleUsageWarning } from './bubble-usage/index.js';
import { printGuards, printTrack, snapshotTrack } from './print.js';
/** After the agent's bubble: the yes to its review is the go for the next one too. */
const AFTER_POP = '▶ go on — their yes covers the next step too. Do its work, then show them the result and wait for a yes ' +
    'before you run done. If the next step is fog or theirs to do, wait for them there.';
/** After a bubble the human did there was no review to say yes to, so nothing covers the next one yet. */
const AFTER_HUMAN_POP = '⏸ stop — that was their own work, so there is no yes that covers the next step. Show them the track line and what comes next, ' +
    'and wait for their go.';
/** Every bubble-level command, so an unknown one is named before any track is looked up. */
const COMMANDS = ['show', 'status', 'add', 'insert', 'remove', 'rm', 'move', 'mv', 'rename', 'handoff', 'goal', 'guard', 'title', 'hint', 'boundary', 'own', 'finding', 'fog', 'next', 'type', 'why', 'answer', 'fill', 'done', 'approve'];
/** Commands that take --to <track>: add, insert, hint and boundary write into it; move sends bubbles to it. */
const TO_COMMANDS = ['add', 'insert', 'hint', 'boundary', 'move', 'mv'];
/** The current track, loaded; throws when there is none or it can't be read. */
export function currentTrack(dir) {
    const found = lib.findTrack(dir);
    if (!found) {
        const bubblesDir = lib.findBubblesDir(dir);
        const names = bubblesDir ? lib.listTracks(bubblesDir) : [];
        if (!bubblesDir || !names.length)
            throw new Error(`no bubble track found from ${dir} — start one with: switch <name>`);
        throw new Error(`current track "${lib.currentName(bubblesDir)}" not found — use: switch <name> (tracks: ${names.join(', ')})`);
    }
    if (!found.track)
        throw new Error(`invalid ${found.file}: ${found.error}`);
    return found;
}
/** The --to track, loaded; it must already exist. Whether it is current doesn't change. */
function namedTrack(dir, name) {
    lib.checkName(name);
    const bubblesDir = lib.findBubblesDir(dir);
    const file = bubblesDir && lib.trackPath(bubblesDir, name);
    if (!bubblesDir || !file || !fs.existsSync(file))
        throw new Error(`no track "${name}" — create it first: create ${name}`);
    try {
        return { file, name, bubblesDir, track: lib.loadTrack(file) };
    }
    catch (err) {
        throw new Error(`invalid ${file}: ${err.message}`);
    }
}
/** add/insert words: `? [why]` is fog with its reason; `--fog [title]` still names the fog; anything else is a todo. */
function addBubble(track, args, fog, at) {
    if (args[0] === '?')
        return lib.add(track, undefined, { fog: true, at, why: args.slice(1).join(' ') || undefined });
    return lib.add(track, args.join(' ') || undefined, { fog, at });
}
/** The bubbles at N or N:M (omitted: the active one), for checks that need them before the op runs. */
function picked(track, spec) {
    const [from, to] = spec === undefined ? [lib.resolve(track), lib.resolve(track)] : lib.resolveRange(track, spec);
    return track.bubbles.slice(from, to + 1);
}
const closedError = (name) => new Error(`track "${name}" is closed (read-only) — fork, diverge or switch to keep working`);
/** guard words: `drop N` · `drop --all` drop, `N <text>` rewrites guard N, anything else is a new guard. */
function guardWords(track, args, { all, force }) {
    const [first, ...rest] = args;
    if (first === 'drop') {
        if (all && !rest.length)
            return lib.dropAllGuards(track, { force });
        if (all || rest.length !== 1 || !isAddr(rest[0]))
            throw new Error('usage: guard drop N | guard drop --all');
        return lib.dropGuard(track, Number(rest[0]));
    }
    const n = isAddr(first) ? Number(first) : null;
    const text = (n === null ? args : rest).join(' ');
    if (!text)
        throw new Error(n === null ? 'guard needs text (guard N <text> rewrites guard N; guard drop N | --all drops)' : `guard ${n} needs text: guard ${n} <text> rewrites it (guard drop ${n} drops it)`);
    if (text === '-')
        throw new Error('guards drop with: guard drop N | guard drop --all');
    return n === null ? lib.addGuard(track, text) : lib.rewriteGuard(track, n, text);
}
/** Run a bubble-level command on the current track (or the --to track); returns an exit code. */
export function runBubbleCommand(cmd, args, { dir, opts, renderOpts }) {
    if (!COMMANDS.includes(cmd))
        throw new Error(`unknown command "${cmd}" — try: help`);
    if (opts.to !== undefined && !TO_COMMANDS.includes(cmd))
        throw new Error(`--to works only with add, insert, hint, boundary and move`);
    // add, insert, hint and boundary --to change the --to track; move --to takes from the current one.
    const into = opts.to !== undefined && cmd !== 'move' && cmd !== 'mv';
    const found = into ? namedTrack(dir, opts.to) : currentTrack(dir);
    const { file, track } = found;
    const before = into ? undefined : snapshotTrack(track); // a --to track's notes may not be in the chat yet: print them all
    let msg;
    let saveFirst; // another track's save, run once nothing can be refused any more
    let after; // cross-track follow-up (fork links), run once this track is saved
    let afterPop = ''; // what to do next, when a bubble was popped
    const force = opts.force || track.draft; // a draft is still being refined: its goal, hints and boundaries change freely
    switch (cmd) {
        case 'show':
        case 'status':
            return printTrack(file, track, renderOpts);
        case 'add':
            msg = addBubble(track, args, opts.fog, opts.at);
            break;
        case 'insert': {
            if (args[0] === 'at')
                args.shift();
            const at = needAddr(args, 'insert at N <title> | insert at N ? [why]');
            msg = addBubble(track, args, opts.fog, at);
            break;
        }
        case 'remove':
        case 'rm':
            if (!isRange(args[0]))
                throw new Error('usage: remove N | remove N:M');
            links.checkLinksClosed(file, picked(track, args[0]), { sides: true });
            msg = lib.remove(track, args[0]);
            break;
        case 'move':
        case 'mv': {
            const usage = 'usage: move N to M | move N:M to M | move N:M --to <track>';
            if (!isRange(args[0]))
                throw new Error(usage);
            const spec = args.shift();
            if (opts.to !== undefined) {
                if (args.length)
                    throw new Error(usage);
                const target = namedTrack(dir, opts.to);
                if (target.file === file)
                    throw new Error(`"${target.name}" is the current track — use: move N to M`);
                if (target.track.closed)
                    throw closedError(target.name);
                msg = lib.moveTo(track, spec, target.track, target.name, found.name);
                msg += `\n\n${lib.render(target.track, renderOpts)}`; // its own block, like the current track's below
                saveFirst = () => lib.saveTrack(target.file, target.track); // first: a crash in between duplicates, never loses
                break;
            }
            if (args[0] === 'to')
                args.shift();
            if (!isAddr(args[0]))
                throw new Error(usage);
            msg = lib.move(track, spec, args[0]);
            break;
        }
        case 'rename': {
            const addr = needAddr(args, 'rename N <title>');
            msg = lib.rename(track, addr, args.join(' '));
            after = () => links.syncForkTitle(file, track.bubbles[lib.resolve(track, addr)]);
            break;
        }
        case 'handoff':
            msg = lib.setHandoff(track, args.join(' '));
            if (track.handoff)
                msg += ` — in a fresh chat run: /bubble switch ${found.name}`;
            break;
        case 'goal':
            msg = lib.setGoal(track, args.join(' '), { force });
            break;
        case 'guard':
            if (args[0] === 'show') {
                if (args.length > 1)
                    throw new Error('usage: guard show (it takes nothing else)');
                if (track.guards && track.guards.length)
                    printGuards(track, renderOpts);
                else
                    console.log('no guards — add one: guard <text>');
                return 0;
            }
            msg = guardWords(track, args, opts);
            break;
        case 'title':
            msg = lib.setTitle(track, args.join(' '));
            after = () => links.syncTitle(file, track);
            break;
        case 'hint': {
            const addr = needAddr(args, 'hint N <text> | hint N M <text> --force | hint N M - --force | hint N - --force');
            msg = lib.hint(track, addr, args.join(' '), { force });
            break;
        }
        case 'boundary': {
            const usage = 'boundary N <places> [--force] | boundary N - --force';
            const addr = needAddr(args, usage);
            if (!args.length)
                throw new Error(`usage: ${usage}`); // bare, it would clear the boundary unasked
            msg = lib.setBoundary(track, addr, args.join(' '), { force });
            break;
        }
        case 'own': {
            const spec = isRange(args[0]) ? args.shift() : undefined;
            const back = args[0] === '-';
            if (args.length > (back ? 1 : 0))
                throw new Error('usage: own [N | N:M] | own [N | N:M] -');
            msg = back ? lib.handBack(track, spec, { force: opts.force }) : lib.own(track, spec, { force: opts.force });
            break;
        }
        case 'finding': {
            const addr = needAddr(args, 'finding N <text> | finding N M - | finding N -');
            msg = lib.finding(track, addr, args.join(' '));
            break;
        }
        case 'fog': {
            const spec = isRange(args[0]) ? args.shift() : undefined;
            links.checkLinksClosed(file, picked(track, spec));
            msg = lib.fog(track, spec, args[0], { force: opts.force });
            break;
        }
        case 'next':
        case 'type': {
            // type is the old name of next: it still works, but the help names only next
            const addr = isAddr(args[0]) ? args.shift() : undefined;
            msg = lib.setFogMark(track, addr, args[0]);
            break;
        }
        case 'why':
        case 'answer': {
            const addr = isAddr(args[0]) ? args.shift() : undefined;
            msg = (cmd === 'why' ? lib.setWhy : lib.setAnswer)(track, addr, args.join(' '));
            break;
        }
        case 'fill': {
            const addr = isAddr(args[0]) ? args.shift() : undefined;
            msg = lib.fill(track, addr, args.join(' '));
            break;
        }
        case 'done': {
            if (track.draft)
                throw new Error(`track "${found.name}" is a draft — no work starts before the human approves it: approve`);
            const active = lib.activeBubble(track);
            if (active)
                links.checkForkFinished(file, active, { force: opts.force });
            afterPop = active && lib.ownedByHuman(track, active) ? AFTER_HUMAN_POP : AFTER_POP;
            msg = lib.done(track);
            // The last done closes the track (no ask), then a finished fork pops its parent bubble.
            after = () => [...links.closeIfDone(file, track), ...links.popFinishedParents(file, track)].join('\n');
            break;
        }
        case 'approve':
            if (args.length)
                throw new Error('usage: approve (it approves the current draft and takes nothing else)');
            if (track.closed)
                throw closedError(found.name);
            msg = lib.approve(track);
            break;
        default:
            throw new Error(`unknown command "${cmd}" — try: help`);
    }
    // A closed track is archived: every change above is refused before anything is written.
    if (track.closed)
        throw closedError(found.name);
    if (into)
        msg += ` — on track "${found.name}"; the current track stays "${lib.currentName(found.bubblesDir)}"`;
    if (saveFirst)
        saveFirst();
    lib.saveTrack(file, track);
    const linked = after ? after() : '';
    console.log(linked ? `${msg}\n${linked}` : msg);
    console.log('');
    printTrack(file, track, renderOpts, cmd === 'guard' || cmd === 'approve', before);
    if (afterPop && lib.activeBubble(track)) {
        console.log('');
        const usageWarning = bubbleUsageWarning(found.name, 'done');
        if (usageWarning)
            console.log(usageWarning);
        console.log(afterPop);
    }
    return 0; // exit 3 is reserved for `show`, so a successful mutation never looks like an error
}
