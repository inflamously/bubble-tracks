// A checkpoint spans a Git commit, its local ref and the track save. Retry only the unfinished writes.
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
import { checkGitData } from '../extensions/git/validate.js';
import { verifyTrackBranch } from '../git/branches.js';
import { commitFiles, planCheckpoint, retainCheckpoint } from '../git/checkpoint.js';
import { git } from '../git/command.js';
import * as lib from '../index.js';
import { finishBubble } from '../links/index.js';
import * as store from '../store.js';
import { activeTrack } from '../tracks/active-track.js';
import { checkpointPath, WorkspaceLock } from './lock.js';
import { ErrorsCheckpoint } from '../errors/checkpoint.errors.js';
import { ErrorsGitIdentity } from '../errors/git-identity.errors.js';
import { ErrorsStore } from '../errors/store.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
function identityFor(track, id) {
    const data = track.extensions?.git;
    if (!data) {
        MessageWriterService.throwError(ErrorsCheckpoint.ERROR_GIT_REQUIRED);
    }
    checkGitData(data);
    const identity = data.bubbles[id];
    if (!identity) {
        MessageWriterService.throwError(ErrorsGitIdentity.ERROR_IDENTITY_MISSING(id));
    }
    return { data, identity };
}
/** Publish a complete record before Git can advance HEAD. */
function publish(file, pending) {
    const checksum = crc32(JSON.stringify(pending));
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({ pending, checksum }), { flag: 'wx', mode: 0o600, flush: true });
    fs.renameSync(temp, file);
}
function finish(lock, loaded, pending) {
    const { track, file, contents, bubblesDir } = loaded;
    const { data, identity } = identityFor(track, pending.id);
    if (identity.uuid !== pending.uuid || loaded.name !== pending.name) {
        MessageWriterService.throwError(ErrorsCheckpoint.ERROR_IDENTITY_CHANGED);
    }
    if (!identity.commit && contents !== pending.before) {
        MessageWriterService.throwError(ErrorsCheckpoint.ERROR_TRACK_CHANGED);
    }
    const commit = retainCheckpoint(bubblesDir, pending);
    if (identity.commit && identity.commit !== commit) {
        MessageWriterService.throwError(ErrorsCheckpoint.ERROR_CHECKPOINT_REPLACEMENT);
    }
    if (!identity.commit) {
        const bubbles = { ...data.bubbles, [pending.id]: { ...identity, commit } };
        track.extensions = { ...track.extensions, git: { ...data, bubbles } };
        store.saveLockedTrack(lock, file, track, contents);
    }
    const messages = [
        `Git checkpoint ${commit}`,
        ...finishBubble(lock, file, track, { recovering: Boolean(identity.commit) }),
    ];
    fs.unlinkSync(checkpointPath(bubblesDir));
    return messages.join('\n');
}
/**
 * Journal the accepted files, commit them if changed, then save completion and any parent updates.
 *
 * @param lock Writer lock held for the current workspace.
 * @param loaded Current track after the in-memory completion, with the original file text for comparison.
 * @param bubble Just-completed bubble carrying its local ID for Git identity lookup.
 * @param files Individually accepted paths relative to the project root.
 * @returns Messages about the checkpoint and completion, including an empty selection's skipped commit.
 */
export function saveCheckpoint(lock, loaded, bubble, files) {
    const { name, bubblesDir, file, track, contents } = loaded;
    store.checkVersion(lock, file, contents);
    if (store.currentName(bubblesDir) !== name) {
        MessageWriterService.throwError(ErrorsStore.ERROR_CURRENT_TRACK_CHANGED);
    }
    const branch = verifyTrackBranch(file, track);
    if (!branch || bubble.id === undefined) {
        MessageWriterService.throwError(ErrorsCheckpoint.ERROR_BRANCH_AND_UUID_REQUIRED);
    }
    const { identity } = identityFor(track, bubble.id);
    if (identity.commit) {
        MessageWriterService.throwError(ErrorsCheckpoint.ERROR_CHECKPOINT_REPLACEMENT);
    }
    const checkpoint = planCheckpoint(bubblesDir, identity.uuid, files);
    if (!checkpoint) {
        store.saveLockedTrack(lock, file, track, contents);
        return ['No changes in the selected files — skipped empty commit', ...finishBubble(lock, file, track)].join('\n');
    }
    const pending = { ...checkpoint, name, branch: branch.name, id: bubble.id, before: contents };
    const journal = checkpointPath(bubblesDir);
    publish(journal, pending);
    try {
        commitFiles(bubblesDir, checkpoint, bubble.title);
    }
    catch (error) {
        if (git(bubblesDir, 'rev-parse', '--verify', 'HEAD') === checkpoint.parent) {
            fs.unlinkSync(journal);
        }
        throw error;
    }
    return finish(lock, loaded, pending);
}
/**
 * Resume an interrupted checkpoint save without creating another commit or completing another bubble.
 *
 * @param dir Project's `.bubble-tracks` directory.
 * @returns Recovery messages if the original command was handled, or `undefined` if no journal exists.
 * @throws If the pending checkpoint cannot be matched to the track, branch and commit.
 */
export function recoverCheckpoint(dir) {
    const env_1 = { stack: [], error: void 0, hasError: false };
    try {
        const journal = checkpointPath(dir);
        if (!fs.existsSync(journal)) {
            return;
        }
        const lock = __addDisposableResource(env_1, WorkspaceLock.acquire(dir, { recovery: true }), false);
        if (!fs.existsSync(journal)) {
            MessageWriterService.throwError(ErrorsCheckpoint.ERROR_CHECKPOINT_FINISHED);
        }
        const { pending, checksum } = JSON.parse(fs.readFileSync(journal, 'utf8'));
        if (!pending || crc32(JSON.stringify(pending)) !== checksum) {
            MessageWriterService.throwError(ErrorsCheckpoint.ERROR_CHECKPOINT_JOURNAL_INVALID);
        }
        const loaded = activeTrack(dir);
        const { file, track } = loaded;
        const { closed: _closed, ...openTrack } = track;
        const branch = verifyTrackBranch(file, openTrack);
        if (branch?.name !== pending.branch || loaded.name !== pending.name) {
            MessageWriterService.throwError(ErrorsCheckpoint.ERROR_TRACK_OR_BRANCH_CHANGED);
        }
        if (git(dir, 'rev-parse', '--verify', 'HEAD') === pending.parent) {
            fs.unlinkSync(journal);
            MessageWriterService.throwError(ErrorsCheckpoint.ERROR_COMMIT_MISSING);
        }
        const { identity } = identityFor(track, pending.id);
        if (!identity.commit) {
            if (lib.activeBubble(track)?.id !== pending.id) {
                MessageWriterService.throwError(ErrorsCheckpoint.ERROR_ACTIVE_BUBBLE_CHANGED);
            }
            lib.ops.done(track);
        }
        return `Recovered interrupted checkpoint on "${pending.name}"\n${finish(lock, loaded, pending)}`;
    }
    catch (e_1) {
        env_1.error = e_1;
        env_1.hasError = true;
    }
    finally {
        __disposeResources(env_1);
    }
}
