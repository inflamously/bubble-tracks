// Bubble-level commands: act on the current track (show, add, insert, remove, move, own, fog, fill, done, approve, ...),
// or with --to on another one (add, insert, hint, boundary write into it; move sends bubbles to it).
var __addDisposableResource = (this && this.__addDisposableResource) || function (env, value, async) {
    if (value !== null && value !== void 0) {
        if (typeof value !== "object" && typeof value !== "function") throw new TypeError("Object expected.");
        var dispose, inner;
        if (async) {
            if (!Symbol.asyncDispose) throw new TypeError("Symbol.asyncDispose is not defined.");
            dispose = value[Symbol.asyncDispose];
        }
        if (dispose === void 0) {
            if (!Symbol.dispose) throw new TypeError("Symbol.dispose is not defined.");
            dispose = value[Symbol.dispose];
            if (async) inner = dispose;
        }
        if (typeof dispose !== "function") throw new TypeError("Object not disposable.");
        if (inner) dispose = function() { try { inner.call(this); } catch (e) { return Promise.reject(e); } };
        env.stack.push({ value: value, dispose: dispose, async: async });
    }
    else if (async) {
        env.stack.push({ async: true });
    }
    return value;
};
var __disposeResources = (this && this.__disposeResources) || (function (SuppressedError) {
    return function (env) {
        function fail(e) {
            env.error = env.hasError ? new SuppressedError(e, env.error, "An error was suppressed during disposal.") : e;
            env.hasError = true;
        }
        var r, s = 0;
        function next() {
            while (r = env.stack.pop()) {
                try {
                    if (!r.async && s === 1) return s = 0, env.stack.push(r), Promise.resolve().then(next);
                    if (r.dispose) {
                        var result = r.dispose.call(r.value);
                        if (r.async) return s |= 2, Promise.resolve(result).then(next, function(e) { fail(e); return next(); });
                    }
                    else s |= 1;
                }
                catch (e) {
                    fail(e);
                }
            }
            if (s === 1) return env.hasError ? Promise.reject(env.error) : Promise.resolve();
            if (env.hasError) throw env.error;
        }
        return next();
    };
})(typeof SuppressedError === "function" ? SuppressedError : function (error, suppressed, message) {
    var e = new Error(message);
    return e.name = "SuppressedError", e.error = error, e.suppressed = suppressed, e;
});
import * as lib from '../index.js';
import * as store from '../store.js';
import { WorkspaceLock } from '../journaler/lock.js';
import { saveCheckpoint } from '../journaler/checkpoint.js';
import { runGitCommand, startTrackBranch } from './git.js';
import * as links from '../links/index.js';
import { isAddr, isRange, needAddr } from './args.js';
import { bubbleUsageWarning } from './bubble-usage/index.js';
import { activeTrack, namedTrack } from '../tracks/active-track.js';
import { moveBetweenTracks } from './move/between-tracks.js';
import { printGuards, printMessage, printTrack, snapshotTrack } from './print.js';
import { throwIfTrackClosed } from "../tracks/utils.js";
import { ExtensionMessageService } from "../extensions/message-service.js";
import { MessageWriterService } from "../message-protocol/index.js";
import { ErrorsBubbles } from '../errors/bubbles.errors.js';
import { ErrorsCli } from '../errors/cli.errors.js';
export { activeTrack };
/** Human-led Hybrid uses the same handover for either owner. Only the agent sees the human's reply. */
const AFTER_HUMAN_LED_POP = 'Human-led Hybrid — Honor a pause. Otherwise continue as agreed without asking again. ' +
    'Ask only for a missing choice. Start only delegated work. The next result needs fresh acceptance.';
/** On standard tracks the yes to the agent's review is the go for the next bubble too. */
const AFTER_POP = '▶ go on — their yes covers the next step too. Do its work, then show them the result and wait for a yes ' +
    'before you run done. If the next step is fog or theirs to do, wait for them there.';
/** On standard tracks the human's own work has no review to say yes to. */
const AFTER_HUMAN_POP = '⏸ stop — that was their own work, so there is no yes that covers the next step. Show them the track line and what comes next, ' +
    'and wait for their go.';
/** Every bubble-level command, so an unknown one is named before any track is looked up. */
const COMMANDS = ['show', 'status', 'git', 'add', 'insert', 'remove', 'rm', 'move', 'mv', 'rename', 'handoff', 'goal', 'guard', 'title', 'hint', 'boundary', 'own', 'finding', 'fog', 'next', 'type', 'why', 'answer', 'fill', 'done', 'approve'];
/** Commands that take --to <track>: add, insert, hint and boundary write into it; move sends bubbles to it. */
const TO_COMMANDS = ['add', 'insert', 'hint', 'boundary', 'move', 'mv'];
/** add/insert words: `? [why]` is fog with its reason; `--fog [title]` still names the fog; anything else is a todo. */
function addBubble(track, args, fog = false, at) {
    if (args[0] === '?') {
        return lib.ops.add(track, undefined, { fog: true, at, why: args.slice(1).join(' ') });
    }
    return lib.ops.add(track, args.join(' ') || undefined, { fog, at });
}
/** The bubbles at N or N:M (omitted: the active one), for checks that need them before the op runs. */
function picked(track, spec) {
    const [from, to] = spec === undefined ? [lib.resolve(track), lib.resolve(track)] : lib.resolveRange(track, spec);
    return track.bubbles.slice(from, to + 1);
}
/** guard words: `drop N` · `drop --all` drop, `N <text>` rewrites guard N, anything else is a new guard. */
function guardWords(track, args, { all, force = false }) {
    const [first, ...rest] = args;
    if (first === 'drop') {
        if (all && !rest.length)
            return lib.ops.dropAllGuards(track, { force });
        if (all || rest.length !== 1 || !isAddr(rest[0])) {
            MessageWriterService.throwError(ErrorsBubbles.ERROR_GUARD_DROP_USAGE);
        }
        return lib.ops.dropGuard(track, Number(rest[0]));
    }
    const n = isAddr(first) ? Number(first) : null;
    const text = (n === null ? args : rest).join(' ');
    if (!text) {
        MessageWriterService.throwError(ErrorsBubbles.ERROR_GUARD_TEXT_MISSING(n));
    }
    if (text === '-') {
        MessageWriterService.throwError(ErrorsBubbles.ERROR_GUARD_DROP_SYNTAX);
    }
    return n === null ? lib.ops.addGuard(track, text) : lib.ops.rewriteGuard(track, n, text);
}
/**
 * Run a bubble command, saving edits before printing the resulting track.
 *
 * @param cmd Parsed command name, including aliases such as `status`.
 * @param args Remaining positionals. Commands may consume the address before joining the rest as text.
 * @param ctx Workspace, flags, display settings and extension registry. With `--to`, edits target the named
 *   track while a move takes bubbles from the current track.
 * @returns 3 for a status display blocked by fog, otherwise 0 on success.
 * @throws For unknown commands, invalid input or failed edits.
 */
export function runBubbleCommand(cmd, args, { dir, opts, renderOpts, registry }) {
    if (!COMMANDS.includes(cmd)) {
        MessageWriterService.throwError(ErrorsBubbles.ERROR_COMMAND_UNKNOWN(cmd));
    }
    if (opts.to !== undefined && !TO_COMMANDS.includes(cmd)) {
        MessageWriterService.throwError(ErrorsBubbles.ERROR_TO_UNSUPPORTED);
    }
    // add, insert, hint and boundary --to change the --to track; move --to takes from the current one.
    const editsNamedTrack = opts.to !== undefined && cmd !== 'move' && cmd !== 'mv';
    const loadedTrack = editsNamedTrack ? namedTrack(dir, opts.to) : activeTrack(dir);
    const { file, track } = loadedTrack;
    // The reader may be seeing the named target for the first time, so show all its notes.
    const snapshotBeforeCommand = editsNamedTrack ? undefined : snapshotTrack(track);
    const humanLedHandover = cmd === 'done' && lib.isTrackHybrid(track);
    let msg;
    let checkpointBubble;
    let updateLinkedTracks;
    let nextBubbleGuidance = '';
    const explicitForce = opts.force ?? false;
    const force = explicitForce || track.draft === true; // a draft's goal, hints and boundaries change freely
    function saveChanges(updatedTrack) {
        const env_1 = { stack: [], error: void 0, hasError: false };
        try {
            const lock = __addDisposableResource(env_1, WorkspaceLock.acquire(loadedTrack.bubblesDir), false);
            if (checkpointBubble) {
                return saveCheckpoint(lock, loadedTrack, checkpointBubble, args);
            }
            store.saveLockedTrack(lock, file, updatedTrack, loadedTrack.contents);
            return updateLinkedTracks?.(lock);
        }
        catch (e_1) {
            env_1.error = e_1;
            env_1.hasError = true;
        }
        finally {
            __disposeResources(env_1);
        }
    }
    function saveAndPrint(updatedTrack, commandMessage, extensionMessages = '') {
        if (editsNamedTrack) {
            const currentTrackName = store.currentName(loadedTrack.bubblesDir);
            commandMessage += ` — on track "${loadedTrack.name}"; the current track stays "${currentTrackName}"`;
        }
        const linkedTrackMessage = saveChanges(updatedTrack);
        const followUpMessages = [linkedTrackMessage, extensionMessages].filter(Boolean).join('\n');
        printMessage(commandMessage, followUpMessages);
        const approvingDraft = cmd === 'approve';
        const showGuards = cmd === 'guard' || approvingDraft;
        const printOptions = { ...renderOpts, humanLedHandover, starting: approvingDraft };
        printTrack(file, updatedTrack, printOptions, showGuards, snapshotBeforeCommand);
        if (nextBubbleGuidance && lib.activeBubble(updatedTrack)) {
            console.log('');
            const usageWarning = bubbleUsageWarning(loadedTrack.name, 'done');
            if (usageWarning) {
                console.log(usageWarning);
            }
            console.log(nextBubbleGuidance);
        }
    }
    switch (cmd) {
        case 'show':
        case 'status':
            return printTrack(file, track, renderOpts);
        case 'git': {
            const result = runGitCommand(args, loadedTrack);
            printMessage(result.message, result.followUp);
            printTrack(file, result.track, renderOpts, false, snapshotBeforeCommand);
            return 0;
        }
        case 'add':
        case 'insert': {
            let at = opts.at;
            if (cmd === 'insert') {
                args = args.slice(args[0] === 'at' ? 1 : 0);
                at = needAddr(args, 'insert at N <title> | insert at N ? [why]');
            }
            const result = addBubble(track, args, opts.fog, at);
            registry.onAdd(result, (updatedTrack, extensionResult) => {
                throwIfTrackClosed(loadedTrack);
                saveAndPrint(updatedTrack, result.message, new ExtensionMessageService(new MessageWriterService()).writeExtensionResults(extensionResult).render());
            });
            return 0;
        }
        case 'remove':
        case 'rm': {
            if (!isRange(args[0])) {
                MessageWriterService.throwError(ErrorsBubbles.ERROR_REMOVE_USAGE);
            }
            links.checkLinksClosed(file, picked(track, args[0]), { sides: true });
            const result = lib.ops.remove(track, args[0]);
            registry.onRemove(result, (updatedTrack, extensionResult) => {
                throwIfTrackClosed(loadedTrack);
                const extensionService = new ExtensionMessageService(new MessageWriterService());
                extensionService.writeExtensionResults(extensionResult);
                saveAndPrint(updatedTrack, result.message, extensionService.render());
            });
            return 0;
        }
        case 'move':
        case 'mv': {
            const [spec, ...words] = args;
            if (!isRange(spec)) {
                MessageWriterService.throwError(ErrorsBubbles.ERROR_MOVE_USAGE);
            }
            if (opts.to !== undefined) {
                if (words.length) {
                    MessageWriterService.throwError(ErrorsBubbles.ERROR_MOVE_USAGE);
                }
                return moveBetweenTracks({
                    dir,
                    source: loadedTrack,
                    ...(snapshotBeforeCommand && { before: snapshotBeforeCommand }),
                    spec,
                    targetName: opts.to,
                    force: explicitForce,
                    renderOpts,
                    registry
                });
            }
            const to = words[0] === 'to' ? words[1] : words[0];
            if (!isAddr(to)) {
                MessageWriterService.throwError(ErrorsBubbles.ERROR_MOVE_USAGE);
            }
            const result = lib.ops.move(track, spec, to);
            registry.onMove(result, (updatedTrack, extensionResult) => {
                throwIfTrackClosed(loadedTrack);
                saveAndPrint(updatedTrack, result.message, new ExtensionMessageService(new MessageWriterService()).writeExtensionResults(extensionResult).render());
            });
            return 0;
        }
        case 'rename': {
            const addr = needAddr(args, 'rename N <title>');
            msg = lib.ops.rename(track, addr, args.join(' '));
            updateLinkedTracks = lock => links.syncForkTitle(lock, file, lib.resolveBubble(track, addr).bubble);
            break;
        }
        case 'handoff':
            msg = lib.ops.setHandoff(track, args.join(' '));
            if (track.handoff)
                msg += ` — in a fresh chat run: /bubble switch ${loadedTrack.name}`;
            break;
        case 'goal':
            msg = lib.ops.setGoal(track, args.join(' '), { force });
            break;
        case 'guard':
            if (args[0] === 'show') {
                if (args.length > 1) {
                    MessageWriterService.throwError(ErrorsBubbles.ERROR_GUARD_SHOW_USAGE);
                }
                if (track.guards && track.guards.length)
                    printGuards(track, renderOpts);
                else
                    console.log('no guards — add one: guard <text>');
                return 0;
            }
            msg = guardWords(track, args, opts);
            break;
        case 'title':
            msg = lib.ops.setTitle(track, args.join(' '));
            updateLinkedTracks = lock => links.syncTitle(lock, file, track);
            break;
        case 'hint': {
            const addr = needAddr(args, 'hint N <text> | hint N M <text> --force | hint N M - --force | hint N - --force');
            msg = lib.ops.hint(track, addr, args.join(' '), { force });
            break;
        }
        case 'boundary': {
            const usage = 'boundary N <places> [--force] | boundary N - --force';
            const addr = needAddr(args, usage);
            if (!args.length) {
                MessageWriterService.throwError(ErrorsCli.ERROR_USAGE(usage)); // bare, it would clear the boundary unasked
            }
            msg = lib.ops.setBoundary(track, addr, args.join(' '), { force });
            break;
        }
        case 'own': {
            const spec = isRange(args[0]) ? args.shift() : undefined;
            if (args.length > 1) {
                MessageWriterService.throwError(ErrorsBubbles.ERROR_OWN_USAGE(lib.OWNERS));
            }
            const word = args[0] ?? 'user'; // bare own takes the bubble for the human, own - hands it to the agent
            msg = lib.ops.own(track, spec, word === '-' ? 'agent' : word, { force: explicitForce });
            break;
        }
        case 'finding': {
            const addr = needAddr(args, 'finding N <text> | finding N M - | finding N -');
            msg = lib.ops.finding(track, addr, args.join(' '));
            break;
        }
        case 'fog': {
            const spec = isRange(args[0]) ? args.shift() : undefined;
            links.checkLinksClosed(file, picked(track, spec));
            msg = lib.ops.fog(track, spec, args[0], { force: explicitForce });
            break;
        }
        case 'next':
        case 'type': {
            // type is the old name of next: it still works, but the help names only next
            const addr = isAddr(args[0]) ? args.shift() : undefined;
            msg = lib.ops.setFogMark(track, addr, args[0]);
            break;
        }
        case 'why':
        case 'answer': {
            const addr = isAddr(args[0]) ? args.shift() : undefined;
            msg = (cmd === 'why' ? lib.ops.setWhy : lib.ops.setAnswer)(track, addr, args.join(' '));
            break;
        }
        case 'fill': {
            const addr = isAddr(args[0]) ? args.shift() : undefined;
            msg = lib.ops.fill(track, addr, args.join(' '));
            break;
        }
        case 'done': {
            if (track.draft) {
                MessageWriterService.throwError(ErrorsBubbles.ERROR_DONE_ON_DRAFT(loadedTrack.name));
            }
            const active = lib.activeBubble(track);
            if (active)
                links.checkForkFinished(file, active, { force: explicitForce });
            if (opts.commit && !args.length) {
                MessageWriterService.throwError(ErrorsBubbles.ERROR_DONE_COMMIT_USAGE);
            }
            if (opts.commit && active) {
                if (lib.waitsForOwner(track, active)) {
                    MessageWriterService.throwError(ErrorsBubbles.ERROR_COMMIT_OWNER_MISSING);
                }
                checkpointBubble = active;
            }
            if (humanLedHandover) {
                nextBubbleGuidance = AFTER_HUMAN_LED_POP;
            }
            else {
                nextBubbleGuidance = active && lib.bubbleAssignedToHuman(track, active) ? AFTER_HUMAN_POP : AFTER_POP;
            }
            msg = lib.ops.done(track);
            // The last done closes this track. A human-led parent waits for separate acceptance.
            updateLinkedTracks = lock => links.finishBubble(lock, file, track).join('\n');
            break;
        }
        case 'approve':
            if (args.length) {
                MessageWriterService.throwError(ErrorsBubbles.ERROR_APPROVE_USAGE);
            }
            throwIfTrackClosed(loadedTrack);
            msg = lib.ops.approve(track);
            if (track.extensions?.git) {
                const result = startTrackBranch(loadedTrack);
                printMessage(msg, result.message);
                printTrack(file, result.track, { ...renderOpts, starting: true }, true, snapshotBeforeCommand);
                return 0;
            }
            break;
        default:
            MessageWriterService.throwError(ErrorsBubbles.ERROR_COMMAND_UNKNOWN(cmd));
    }
    throwIfTrackClosed(loadedTrack);
    saveAndPrint(track, msg);
    return 0; // exit 3 is reserved for `show`, so a successful mutation never looks like an error
}
