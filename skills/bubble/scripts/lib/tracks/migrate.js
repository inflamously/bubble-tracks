// Upgrade local bubble IDs and legacy Git identities during project setup.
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
import * as git from '../extensions/git/state.js';
import { WorkspaceLock } from '../journaler/lock.js';
import * as model from '../model.js';
import * as store from '../store.js';
import { ErrorsStore } from '../errors/store.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
/** Preserve every assigned ID. Guessing which duplicate owns a link would break it. */
function checkIds(track) {
    const seen = new Set();
    for (const bubble of track.bubbles) {
        if (typeof bubble?.title !== 'string' || !['todo', 'active', 'fog', 'done'].includes(bubble.state)) {
            MessageWriterService.throwError(ErrorsStore.ERROR_BUBBLE_INVALID);
        }
        const id = bubble.id;
        if (id === undefined) {
            continue;
        }
        if (!Number.isSafeInteger(id) || id < 1 || seen.has(id)) {
            MessageWriterService.throwError(ErrorsStore.ERROR_BUBBLE_ID_INVALID(id));
        }
        seen.add(id);
    }
    if (track.nextId !== undefined && (!Number.isSafeInteger(track.nextId) || track.nextId < 0)) {
        MessageWriterService.throwError(ErrorsStore.ERROR_NEXT_ID_INVALID);
    }
}
/** Keep unrelated fields exactly as stored, including older owner and fog fields. */
function migrate(track) {
    if (track.closed) {
        return;
    }
    checkIds(track);
    if (track.git === true) {
        return git.readLegacyGit(track);
    }
    // An empty track normally has no counter yet.
    if (track.bubbles.length === 0 && track.nextId === undefined) {
        return;
    }
    const numbered = model.withBubbleIds(track);
    if (numbered.nextId !== track.nextId) {
        return numbered;
    }
}
/** Validate every proposed track before writing the first backup or replacement. */
function plan(dir) {
    const changes = [];
    for (const name of store.listTracks(dir)) {
        const file = store.trackPath(dir, name);
        if (!fs.lstatSync(file).isFile()) {
            continue;
        }
        try {
            const { track, contents } = store.readStoredTrack(file);
            const updated = migrate(track);
            if (!updated) {
                continue;
            }
            if (!Number.isSafeInteger(updated.nextId)) {
                MessageWriterService.throwError(ErrorsStore.ERROR_BUBBLE_IDS_EXHAUSTED);
            }
            changes.push({ file, before: contents, after: store.serializeTrack(updated) });
        }
        catch (error) {
            MessageWriterService.throwError(ErrorsStore.ERROR_MIGRATION_FAILED(file, error.message));
        }
    }
    return changes;
}
/** Back up the entire batch before replacing any track. Roll back only our own writes. */
function apply(dir, changes) {
    const env_1 = { stack: [], error: void 0, hasError: false };
    try {
        const lock = __addDisposableResource(env_1, WorkspaceLock.acquire(dir), false);
        for (const { file, before } of changes) {
            store.checkVersion(lock, file, before);
        }
        for (const { file, before } of changes) {
            store.replaceTrackFile(lock, `${file}.bak`, before);
        }
        const saved = [];
        try {
            for (const change of changes) {
                store.checkVersion(lock, change.file, change.before);
                store.replaceTrackFile(lock, change.file, change.after);
                saved.push(change);
            }
        }
        catch (error) {
            for (const { file, before, after } of saved) {
                store.checkVersion(lock, file, after);
                store.replaceTrackFile(lock, file, before);
            }
            throw error;
        }
    }
    catch (e_1) {
        env_1.error = e_1;
        env_1.hasError = true;
    }
    finally {
        __disposeResources(env_1);
    }
}
/**
 * Upgrade missing local bubble IDs and legacy Git data for open tracks during setup.
 *
 * @param project Project root. Only files in its own `.bubble-tracks` directory participate.
 * @param dryRun Validate and list changes without acquiring a lock or writing backups.
 * @returns Paths of tracks that need migration, whether previewed or written.
 * @throws If validation fails. A real migration backs up the whole batch before replacing files.
 */
export function migrateProjectTracks(project, dryRun) {
    const dir = path.join(project, store.TRACK_DIR);
    if (!fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
        return [];
    }
    const changes = plan(dir);
    if (!dryRun && changes.length) {
        apply(dir, changes);
    }
    return changes.map(change => change.file);
}
