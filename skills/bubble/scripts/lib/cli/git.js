// Git opt-in and the shared branch start for draft approval and explicit acceptance.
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
import { enableGit } from '../extensions/git/identity.js';
import { checkNamespaces } from '../extensions/validate.js';
import { branchName, createBranch, planBranch, verifyTrackBranch } from '../git/branches.js';
import { WorkspaceLock } from '../journaler/lock.js';
import * as store from '../store.js';
import { throwIfTrackClosed } from '../tracks/utils.js';
import { ErrorsGit } from '../errors/git.errors.js';
import { ErrorsStore } from '../errors/store.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
/** Do all track checks under the writer lock before asking Git to change the checkout. */
export function startTrackBranch(loaded) {
    const env_1 = { stack: [], error: void 0, hasError: false };
    try {
        const { bubblesDir, contents, file, name, track } = loaded;
        const git = track.extensions?.git;
        if (!git) {
            MessageWriterService.throwError(ErrorsGit.ERROR_GIT_DISABLED);
        }
        if (track.draft) {
            MessageWriterService.throwError(ErrorsGit.ERROR_BRANCH_REQUIRES_APPROVAL);
        }
        if (track.parent) {
            MessageWriterService.throwError(ErrorsGit.ERROR_BRANCH_REQUIRES_PARENT);
        }
        const lock = __addDisposableResource(env_1, WorkspaceLock.acquire(bubblesDir), false);
        store.checkVersion(lock, file, contents);
        if (store.currentName(bubblesDir) !== name) {
            MessageWriterService.throwError(ErrorsStore.ERROR_CURRENT_TRACK_CHANGED);
        }
        const existing = verifyTrackBranch(file, track);
        if (existing) {
            return { track, message: `Already on Git branch "${existing.name}"` };
        }
        const branch = planBranch(bubblesDir, name);
        const updated = { ...track, extensions: { ...track.extensions, git: { ...git, branch } } };
        checkNamespaces(updated);
        createBranch(bubblesDir, branch);
        try {
            store.saveLockedTrack(lock, file, updated, contents);
        }
        catch (error) {
            MessageWriterService.throwError(ErrorsGit.ERROR_BRANCH_SAVE_FAILED(branch.name, error.message));
        }
        return { track: updated, message: `Created and switched to Git branch "${branch.name}" from "${branch.base}" at ${branch.baseCommit}` };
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
 * Handle explicit Git opt-in or branch creation on an open track.
 *
 * @param args Exactly one subcommand. `enable` assigns identities, `branch` can change the checkout.
 * @param loaded Current track with the original file contents for version checks.
 * @returns The resulting track, confirmation and any branch offer for the caller to display.
 */
export function runGitCommand(args, loaded) {
    const { bubblesDir, contents, file, name, track } = loaded;
    const [action] = args;
    if (args.length !== 1 || (action !== 'enable' && action !== 'branch')) {
        MessageWriterService.throwError(ErrorsGit.ERROR_GIT_USAGE);
    }
    throwIfTrackClosed(loaded);
    if (action === 'branch') {
        return startTrackBranch(loaded);
    }
    const enabled = enableGit(track, bubblesDir);
    if (enabled === track) {
        return { track, message: `Git mode already enabled on track "${name}" — each bubble has a UUID` };
    }
    store.saveTrack(file, enabled, contents);
    const message = `Git mode enabled on track "${name}" — each bubble has a UUID`;
    if (track.draft) {
        return { track: enabled, message, followUp: `Approval will create and switch to Git branch "${branchName(name)}".` };
    }
    if (track.parent) {
        return { track: enabled, message };
    }
    const proposal = `To isolate this track, run "bubble git branch" to create and switch to "${branchName(name)}". Otherwise stay on the current branch.`;
    return { track: enabled, message, followUp: proposal };
}
