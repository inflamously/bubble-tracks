// Track-level commands: which track is current (init, create, switch, tracks, close, delete, fork, diverge),
// who does its bubbles' work (--ownership on switch, create and init), and whether it starts as a draft (create --draft).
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
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as lib from '../index.js';
import * as store from '../store.js';
import { verifyTrackBranch } from '../git/branches.js';
import { WorkspaceLock } from '../journaler/lock.js';
import * as links from '../links/index.js';
import { isAddr } from './args.js';
import { printTrack } from './print.js';
import { ErrorsStore } from '../errors/store.errors.js';
import { ErrorsTracks } from '../errors/tracks.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
/** Open track names: a closed one only shows read-only, so it's no slip target. Unreadable ones count. */
function openTracks(bubblesDir) {
    return store.listTracks(bubblesDir).filter((name) => {
        try {
            return !store.loadTrack(store.trackPath(bubblesDir, name)).closed;
        }
        catch {
            return true;
        }
    });
}
/** Refuse a new track whose name looks like a slip for an open one; `create` still makes it. */
function refuseNearMiss(bubblesDir, name) {
    const near = lib.nearMisses(name, openTracks(bubblesDir));
    if (!near.length)
        return;
    MessageWriterService.throwError(ErrorsTracks.ERROR_TRACK_NEAR_MISS(name, near));
}
/** switch --ownership on an existing track: set the mode and save it. A closed track refuses, before anything is written. */
function switchOwnership(lock, file, name, track, mode) {
    if (track.closed) {
        MessageWriterService.throwError(ErrorsTracks.ERROR_OWNERSHIP_CLOSED(name, lib.ownershipOf(track)));
    }
    const msg = lib.ops.setOwnership(track, mode);
    store.saveLockedTrack(lock, file, track);
    return msg;
}
/**
 * Handle creation, selection, listing, linking, closure and deletion of tracks.
 *
 * @param cmd Parsed track command such as `switch`, `fork` or `close`.
 * @param args Mutable positional words. Commands may consume the bubble address and track name before reading a title.
 * @param ctx Starting directory, command flags and display settings.
 * @returns The command exit code, or `undefined` to let the next handler try.
 */
export function runTrackCommand(cmd, args, { dir, opts, renderOpts }) {
    const bubblesDir = store.findBubblesDir(dir) || path.join(dir, store.TRACK_DIR);
    const create = (name, title) => {
        const env_5 = { stack: [], error: void 0, hasError: false };
        try {
            store.checkName(name);
            const file = store.trackPath(bubblesDir, name);
            const track = { title: title || name, bubbles: [] };
            const owned = opts.ownership !== undefined;
            if (owned)
                lib.ops.setOwnership(track, opts.ownership); // a bad mode throws here, so it creates nothing
            if (opts.draft)
                track.draft = true;
            const lock = __addDisposableResource(env_5, WorkspaceLock.acquire(bubblesDir), false);
            store.saveLockedTrack(lock, file, track);
            store.setCurrent(bubblesDir, name);
            console.log(`created ${track.draft ? 'draft' : 'track'} "${name}" (${file})`);
            if (owned)
                console.log(lib.ops.describeOwnership(track));
            console.log('');
            printTrack(file, track, { ...renderOpts, starting: true });
            return 0;
        }
        catch (e_5) {
            env_5.error = e_5;
            env_5.hasError = true;
        }
        finally {
            __disposeResources(env_5);
        }
    };
    switch (cmd) {
        case 'init': {
            const file = store.trackPath(bubblesDir, store.DEFAULT_NAME);
            if (fs.existsSync(file)) {
                MessageWriterService.throwError(ErrorsTracks.ERROR_INIT_EXISTS(file));
            }
            return create(store.DEFAULT_NAME, args.join(' ') || path.basename(dir));
        }
        case 'create': {
            const name = store.checkName(args.shift());
            const same = lib.sameName(name, store.listTracks(bubblesDir));
            if (same) {
                MessageWriterService.throwError(ErrorsTracks.ERROR_TRACK_EXISTS(same));
            }
            return create(name, args.join(' '));
        }
        case 'switch': {
            const env_1 = { stack: [], error: void 0, hasError: false };
            try {
                let name = args.shift();
                if (!name) {
                    // bare switch: resume the current (last switched-to) track, else the default one
                    name = [store.currentName(bubblesDir), store.DEFAULT_NAME].find((n) => fs.existsSync(store.trackPath(bubblesDir, n)));
                    if (!name) {
                        MessageWriterService.throwError(ErrorsTracks.ERROR_NO_TRACKS);
                    }
                }
                store.checkName(name);
                // names ignore case: Flow-Analysis resumes flow-analysis, as stored, on every file system
                const asked = name;
                name = lib.sameName(name, store.listTracks(bubblesDir)) ?? name;
                const file = store.trackPath(bubblesDir, name);
                if (!fs.existsSync(file)) {
                    refuseNearMiss(bubblesDir, name);
                    return create(name, args.join(' '));
                }
                const lock = __addDisposableResource(env_1, WorkspaceLock.acquire(bubblesDir), false);
                const track = store.loadTrack(file);
                const branch = verifyTrackBranch(file, track);
                const owned = opts.ownership === undefined ? undefined : switchOwnership(lock, file, name, track, opts.ownership);
                store.setCurrent(bubblesDir, name);
                const title = args.join(' ');
                // a title on an existing track isn't applied: say so, and how to rename it
                const kept = track.title ? `the title stays "${track.title}"` : 'it keeps no title';
                const resumed = `resumed ${track.draft ? 'draft' : 'track'} "${name}"${asked !== name ? ` (names ignore case: "${asked}" is "${name}")` : ''}`;
                console.log(title && title !== track.title ? `${resumed} — ${kept}; to rename it: title ${title}` : resumed);
                if (branch)
                    console.log(`Verified Git branch "${branch.name}" from "${branch.base}" at ${branch.baseCommit}`);
                if (owned)
                    console.log(owned);
                console.log('');
                printTrack(file, track, { ...renderOpts, starting: true }, true);
                return 0; // the fog warning still prints; exit 3 is show's alone
            }
            catch (e_1) {
                env_1.error = e_1;
                env_1.hasError = true;
            }
            finally {
                __disposeResources(env_1);
            }
        }
        case 'tracks': {
            const names = store.listTracks(bubblesDir);
            if (!names.length) {
                console.log(ErrorsTracks.ERROR_NO_TRACKS);
                return 0;
            }
            if (opts.closed && opts.all) {
                MessageWriterService.throwError(ErrorsTracks.ERROR_FILTER_CONFLICT);
            }
            // By default closed tracks are hidden, except the current one; all-done-but-open tracks still show (they wait
            // to be closed). --closed lists only closed tracks, --all everything.
            const current = store.currentName(bubblesDir);
            let hidden = 0;
            let shown = 0;
            for (const name of names) {
                let line;
                try {
                    const track = store.loadTrack(store.trackPath(bubblesDir, name));
                    const skip = opts.closed ? !track.closed : !opts.all && track.closed && name !== current;
                    if (skip) {
                        if (!opts.closed)
                            hidden++;
                        continue;
                    }
                    line = lib.render(track, renderOpts);
                }
                catch (err) {
                    line = `invalid: ${err.message}`;
                }
                console.log(`${name === current ? '→' : ' '} ${name.padEnd(16)} ${line}`);
                shown++;
            }
            if (opts.closed && !shown)
                console.log('no closed tracks');
            if (hidden)
                console.log(`  ${hidden} closed hidden — tracks --all`);
            return 0;
        }
        case 'fork':
        case 'diverge': {
            const env_2 = { stack: [], error: void 0, hasError: false };
            try {
                // fork: build on the bubble (child.parent, the bubble waits). diverge: a different direction (child.origin, nothing waits).
                if (!fs.existsSync(bubblesDir)) {
                    MessageWriterService.throwError(ErrorsTracks.ERROR_SOURCE_MISSING(cmd));
                }
                const lock = __addDisposableResource(env_2, WorkspaceLock.acquire(bubblesDir), false);
                const found = store.findTrack(dir);
                if (!found) {
                    MessageWriterService.throwError(ErrorsTracks.ERROR_SOURCE_MISSING(cmd));
                }
                if (!found.track) {
                    MessageWriterService.throwError(ErrorsStore.ERROR_TRACK_INVALID(found.file, found.error));
                }
                if (found.track.draft) {
                    MessageWriterService.throwError(ErrorsTracks.ERROR_SOURCE_DRAFT(found.name, cmd));
                }
                const addr = isAddr(args[0]) ? args.shift() : undefined;
                const name = store.checkName(args.shift());
                // A side track can have its own title; a fork's title follows its bubble.
                const title = args.join(' ').trim();
                if (title && cmd === 'fork') {
                    MessageWriterService.throwError(ErrorsTracks.ERROR_FORK_TITLE_UNEXPECTED);
                }
                const childFile = store.trackPath(bubblesDir, name);
                if (fs.existsSync(childFile)) {
                    MessageWriterService.throwError(ErrorsTracks.ERROR_CHILD_EXISTS(name));
                }
                // References are relative paths with forward slashes, so tracks survive a moved checkout and other OSes.
                const rel = (from, to) => path.relative(path.dirname(from), to).split(path.sep).join('/');
                const bubble = (cmd === 'fork' ? lib.ops.markFork : lib.ops.markDiverge)(found.track, addr, rel(found.file, childFile));
                const link = { track: rel(childFile, found.file), bubble: bubble.id, title: bubble.title };
                const child = { title: title || bubble.title, [cmd === 'fork' ? 'parent' : 'origin']: link, bubbles: [] };
                const branch = cmd === 'fork' ? verifyTrackBranch(found.file, found.track) : undefined;
                store.saveLockedTrack(lock, childFile, child);
                // A closed track stays untouched: the child links back to it, but it never learns about the child.
                if (!found.track.closed)
                    store.saveLockedTrack(lock, found.file, found.track);
                store.setCurrent(bubblesDir, name);
                const verb = cmd === 'fork' ? 'forked' : 'diverged from';
                const from = found.track.closed ? ` of closed track "${found.name}"` : '';
                console.log(`${verb} "${bubble.title}"${from} into track "${name}" — a fresh track: ask the human what to do, sketch it, classify all fog`);
                if (branch)
                    console.log(`Fork shares Git branch "${branch.name}"`);
                console.log('');
                return printTrack(childFile, child, { ...renderOpts, starting: true });
            }
            catch (e_2) {
                env_2.error = e_2;
                env_2.hasError = true;
            }
            finally {
                __disposeResources(env_2);
            }
        }
        case 'close': {
            const env_3 = { stack: [], error: void 0, hasError: false };
            try {
                // Closing cascades top down to every fork under the track, whatever its state; side tracks stay open.
                const name = store.checkName(args.shift());
                const file = store.trackPath(bubblesDir, name);
                if (!fs.existsSync(file)) {
                    MessageWriterService.throwError(ErrorsTracks.ERROR_TRACK_MISSING(name));
                }
                const lock = __addDisposableResource(env_3, WorkspaceLock.acquire(bubblesDir), false);
                const track = store.loadTrack(file);
                if (track.draft) {
                    MessageWriterService.throwError(ErrorsTracks.ERROR_CLOSE_DRAFT(name));
                }
                const forks = links.forkTree(file, track);
                const open = forks.filter((f) => f.track && !f.track.closed);
                if (track.closed && !open.length) {
                    MessageWriterService.throwError(ErrorsTracks.ERROR_ALREADY_CLOSED(name));
                }
                if (!opts.force) {
                    const forksToClose = open.map(fork => links.trackLabel(fork.file));
                    MessageWriterService.throwError(ErrorsTracks.ERROR_CLOSE_CONFIRM(name, forksToClose));
                }
                const at = new Date().toISOString();
                const alreadyClosed = !!track.closed;
                if (alreadyClosed) {
                    console.log(`track "${name}" is already closed — closing its open forks`);
                }
                else {
                    track.closed = { at };
                    store.saveLockedTrack(lock, file, track);
                    console.log(`closed track "${name}" — read-only from now on; fork, diverge or switch to keep working`);
                }
                // Finish this subtree first. Closing an ancestor can visit the same forks again.
                const { lines, errors } = links.closeForks(lock, forks, at);
                if (!alreadyClosed) {
                    for (const msg of links.popFinishedParents(lock, file, track))
                        console.log(msg);
                }
                for (const line of lines)
                    console.log(line);
                for (const err of errors)
                    console.error(err);
                console.log('');
                printTrack(file, track, renderOpts);
                return errors.length ? 1 : 0;
            }
            catch (e_3) {
                env_3.error = e_3;
                env_3.hasError = true;
            }
            finally {
                __disposeResources(env_3);
            }
        }
        case 'delete': {
            const env_4 = { stack: [], error: void 0, hasError: false };
            try {
                const name = store.checkName(args.shift());
                const file = store.trackPath(bubblesDir, name);
                if (!fs.existsSync(file)) {
                    MessageWriterService.throwError(ErrorsTracks.ERROR_TRACK_MISSING(name));
                }
                const lock = __addDisposableResource(env_4, WorkspaceLock.acquire(bubblesDir), false);
                // An abandoned draft goes even while it is current: nothing was started on it, and no track is current after it.
                let draft = false;
                try {
                    draft = !!store.loadTrack(file).draft;
                }
                catch {
                    /* unreadable: no draft, so the rules for a track hold */
                }
                const current = name === store.currentName(bubblesDir);
                if (current && !draft) {
                    MessageWriterService.throwError(ErrorsTracks.ERROR_DELETE_CURRENT(name));
                }
                if (!opts.force) {
                    MessageWriterService.throwError(ErrorsTracks.ERROR_DELETE_CONFIRM(name));
                }
                fs.unlinkSync(file);
                if (current)
                    store.clearCurrent(bubblesDir);
                console.log(`deleted ${draft ? 'draft' : 'track'} "${name}"${current ? ' — no track is current now: switch <name>' : ''}`);
                return 0;
            }
            catch (e_4) {
                env_4.error = e_4;
                env_4.hasError = true;
            }
            finally {
                __disposeResources(env_4);
            }
        }
        default:
            return undefined;
    }
}
