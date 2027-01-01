// One pending move per workspace. Replay the validated tracks without rerunning the operation or its hooks.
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
import { crc32 } from 'node:zlib';
import * as store from '../store.js';
import { journalPath, WorkspaceLock } from './lock.js';
import { ErrorsTransfer } from '../errors/transfer.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
/** CRC-32 over both changes, including their original file texts. */
function checksum({ source, target }) {
    return crc32(JSON.stringify({ source, target })).toString(16).padStart(8, '0');
}
/** Encode both tracks' original text and proposed replacements with a checksum for recovery. */
export function serializeTransfer(transfer) {
    return JSON.stringify({ ...transfer, checksum: checksum(transfer) });
}
/** Derive paths from local track names and validate the proposed namespaces before any write. */
function prepare(dir, change) {
    if (typeof change?.name !== 'string' || typeof change.before !== 'string' || !Array.isArray(change.after?.bubbles)) {
        MessageWriterService.throwError(ErrorsTransfer.ERROR_TRANSFER_ENTRY_INVALID);
    }
    store.checkName(change.name);
    for (const bubble of change.after.bubbles) {
        if (typeof bubble?.title !== 'string' || !['todo', 'active', 'fog', 'done'].includes(bubble.state)) {
            MessageWriterService.throwError(ErrorsTransfer.ERROR_TRANSFER_BUBBLE_INVALID);
        }
    }
    const before = JSON.parse(change.before);
    if (!Array.isArray(before?.bubbles)) {
        MessageWriterService.throwError(ErrorsTransfer.ERROR_ORIGINAL_TRACK_INVALID);
    }
    return {
        ...change,
        file: store.trackPath(dir, change.name),
        intended: store.serializeTrack(change.after),
        countChange: change.after.bubbles.length - before.bubbles.length,
    };
}
function prepareTransfer(dir, transfer) {
    const source = prepare(dir, transfer.source);
    const target = prepare(dir, transfer.target);
    if (source.name.toLowerCase() === target.name.toLowerCase() || target.countChange < 1 || target.countChange !== -source.countChange) {
        MessageWriterService.throwError(ErrorsTransfer.ERROR_TRANSFER_INVALID);
    }
    return { source, target };
}
/** A pending track must still match its original. A completed one must match the exact proposal. */
function isSaved(change) {
    const contents = fs.readFileSync(change.file, 'utf8');
    if (contents === change.intended) {
        return true;
    }
    if (contents === change.before) {
        return false;
    }
    MessageWriterService.throwError(ErrorsTransfer.ERROR_TRACK_CHANGED(change.name));
}
/** Keep the journal until both replacements succeed, even if recovery itself is interrupted. */
function finishTransfer(lock, journal, source, target) {
    const sourceSaved = isSaved(source);
    if (!isSaved(target)) {
        store.replaceTrackFile(lock, target.file, target.intended);
    }
    // Check again between replacements. Never remove the original without its copy.
    if (!isSaved(target)) {
        MessageWriterService.throwError(ErrorsTransfer.ERROR_TRACK_REVERTED(target.name));
    }
    if (!sourceSaved && !isSaved(source)) {
        store.replaceTrackFile(lock, source.file, source.intended);
    }
    fs.unlinkSync(journal);
}
/**
 * Save a move under one workspace lock, publishing a journal before either replacement.
 *
 * @param dir Shared `.bubble-tracks` directory for both track files.
 * @param transfer Source and destination changes. Each carries its bare name, exact `before` text and proposed `after` track.
 * @throws If a version changed or the move cannot be applied safely.
 */
export function saveTransfer(dir, transfer) {
    const env_1 = { stack: [], error: void 0, hasError: false };
    try {
        const journal = journalPath(dir);
        const lock = __addDisposableResource(env_1, WorkspaceLock.acquire(dir), false);
        const { source, target } = prepareTransfer(dir, transfer);
        if (isSaved(source) || isSaved(target)) {
            MessageWriterService.throwError(ErrorsTransfer.ERROR_TRANSFER_ALREADY_APPLIED);
        }
        // An interruption before publication can leave an incomplete temp file.
        const tmp = `${journal}.tmp`;
        if (fs.existsSync(tmp)) {
            fs.unlinkSync(tmp);
        }
        fs.writeFileSync(tmp, serializeTransfer(transfer), { flag: 'wx', mode: 0o600, flush: true });
        fs.renameSync(tmp, journal);
        finishTransfer(lock, journal, source, target);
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
 * Finish an interrupted move before loading the tracks for a new command.
 *
 * @param dir Resolved `.bubble-tracks` directory, including when invoked from a project subdirectory.
 * @returns A recovery message if bubble positions may have changed, or `undefined` if no journal existed.
 * @throws If the journal or track versions cannot be verified.
 */
export function recoverTransfer(dir) {
    const env_2 = { stack: [], error: void 0, hasError: false };
    try {
        const journal = journalPath(dir);
        if (!fs.existsSync(journal)) {
            return;
        }
        const lock = __addDisposableResource(env_2, WorkspaceLock.acquire(dir, { recovery: true }), false);
        if (!fs.existsSync(journal)) {
            // Positions may have changed just as if this command had finished the move itself.
            return 'another process finished the pending move';
        }
        try {
            const transfer = JSON.parse(fs.readFileSync(journal, 'utf8'));
            if (!transfer?.checksum || transfer.checksum !== checksum(transfer)) {
                MessageWriterService.throwError(ErrorsTransfer.ERROR_CHECKSUM_INVALID);
            }
            const { source, target } = prepareTransfer(dir, transfer);
            finishTransfer(lock, journal, source, target);
            return `recovered interrupted move from "${source.name}" to "${target.name}"`;
        }
        catch (error) {
            MessageWriterService.throwError(ErrorsTransfer.ERROR_RECOVERY_FAILED(journal, error.message));
        }
    }
    catch (e_2) {
        env_2.error = e_2;
        env_2.hasError = true;
    }
    finally {
        __disposeResources(env_2);
    }
}
