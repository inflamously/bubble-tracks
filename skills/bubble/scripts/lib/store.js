// Where tracks live: find, name, load and save them.
// Layout: .bubble-tracks/<name>.json per track, .bubble-tracks/current names the active one.
// No `current` file = the default track, .bubble-tracks/track.json (name "track").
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
import { checkNamespaces } from './extensions/validate.js';
import { readLegacyGit } from './extensions/git/state.js';
import { WorkspaceLock } from './journaler/lock.js';
import { readOldFields } from './model.js';
export const TRACK_DIR = '.bubble-tracks';
const CURRENT_FILE = 'current';
export const DEFAULT_NAME = 'track';
const NAME_RE = /^[A-Za-z0-9_-]+$/;
// In-place edits (including linked tracks) retain their version outside the persisted model.
const versions = new WeakMap();
// Names and paths.
export function checkName(name) {
    if (!name || !NAME_RE.test(name))
        throw new Error(`bad track name "${name || ''}" (letters, digits, - and _ only)`);
    return name;
}
export const trackPath = (bubblesDir, name) => path.join(bubblesDir, `${name}.json`);
// Finding tracks.
/** Walk up from `dir` looking for a .bubble-tracks directory. */
export function findBubblesDir(dir) {
    let current = path.resolve(dir || '.');
    for (;;) {
        const candidate = path.join(current, TRACK_DIR);
        try {
            if (fs.statSync(candidate).isDirectory())
                return candidate;
        }
        catch {
            /* keep walking */
        }
        const parent = path.dirname(current);
        if (parent === current)
            return null;
        current = parent;
    }
}
/** Track names in a .bubble-tracks dir, sorted. */
export function listTracks(bubblesDir) {
    try {
        return fs
            .readdirSync(bubblesDir)
            .filter((f) => f.endsWith('.json') && NAME_RE.test(f.slice(0, -5)))
            .map((f) => f.slice(0, -5))
            .sort();
    }
    catch {
        return [];
    }
}
// The current pointer: .bubble-tracks/current names the current track.
export function currentName(bubblesDir) {
    try {
        const name = fs.readFileSync(path.join(bubblesDir, CURRENT_FILE), 'utf8').trim();
        if (NAME_RE.test(name))
            return name;
    }
    catch {
        /* no pointer: the default track */
    }
    return DEFAULT_NAME;
}
export function setCurrent(bubblesDir, name) {
    fs.mkdirSync(bubblesDir, { recursive: true });
    fs.writeFileSync(path.join(bubblesDir, CURRENT_FILE), checkName(name) + '\n', 'utf8');
}
/** Drop the pointer, so no named track is current (the default track is, if it exists). */
export function clearCurrent(bubblesDir) {
    try {
        fs.unlinkSync(path.join(bubblesDir, CURRENT_FILE));
    }
    catch {
        /* no pointer: nothing to drop */
    }
}
// Reading and writing one track file.
/** Setup needs the stored fields before the CLI supplies defaults or converts Git data. */
export function readStoredTrack(file) {
    const contents = fs.readFileSync(file, 'utf8');
    const track = JSON.parse(contents);
    if (!track || !Array.isArray(track.bubbles))
        throw new Error('missing "bubbles" array');
    checkNamespaces(track);
    return { track, contents };
}
/** Keep the exact input alongside the track. Legacy conversion can assign IDs in memory. */
export function readTrack(file) {
    const { track, contents } = readStoredTrack(file);
    const loaded = readLegacyGit(readOldFields(track));
    versions.set(loaded, { file, contents });
    return { track: loaded, contents };
}
export function loadTrack(file) {
    return readTrack(file).track;
}
export function serializeTrack(track) {
    checkNamespaces(track);
    return JSON.stringify(track, null, 2) + '\n';
}
/** A new track expects an absent file. A replacement needs the exact version read. */
export function checkVersion(lock, file, before) {
    lock.assertHeld(file);
    const actual = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined;
    if (actual !== before) {
        const name = path.basename(file, '.json');
        throw new Error(`track "${name}" changed since it was read — run show and check bubble numbers before retrying`);
    }
}
/** Replace one whole file under the operation's lock. */
export function replaceTrackFile(lock, file, contents) {
    lock.assertHeld(file);
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, contents, 'utf8');
    fs.renameSync(tmp, file);
}
/** Immutable proposals pass the original text explicitly. In-place edits use their last read or save. */
export function saveLockedTrack(lock, file, track, before) {
    const contents = serializeTrack(track);
    const version = versions.get(track);
    const expected = before ?? (version?.file === file ? version.contents : undefined);
    checkVersion(lock, file, expected);
    replaceTrackFile(lock, file, contents);
    versions.set(track, { file, contents });
}
/** Standalone saves own their lock for the duration of the write. */
export function saveTrack(file, track, before) {
    const env_1 = { stack: [], error: void 0, hasError: false };
    try {
        const lock = __addDisposableResource(env_1, WorkspaceLock.acquire(path.dirname(file)), false);
        saveLockedTrack(lock, file, track, before);
    }
    catch (e_1) {
        env_1.error = e_1;
        env_1.hasError = true;
    }
    finally {
        __disposeResources(env_1);
    }
}
// All of it together: the current track, loaded.
/** Current track: null (none), { file, name, bubblesDir, error } (unreadable), or { file, name, bubblesDir, track }. */
export function findTrack(dir) {
    const bubblesDir = findBubblesDir(dir);
    if (!bubblesDir)
        return null;
    const name = currentName(bubblesDir);
    const file = trackPath(bubblesDir, name);
    if (!fs.existsSync(file))
        return null;
    try {
        return { file, name, bubblesDir, ...readTrack(file) };
    }
    catch (err) {
        return { file, name, bubblesDir, error: err.message };
    }
}
