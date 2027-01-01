// Load the current track or a named track without switching between them.
import * as fs from 'node:fs';
import * as store from '../store.js';
/** Load the current track starting at a project directory. Throw if the pointer or track cannot be resolved. */
export function activeTrack(dir) {
    const found = store.findTrack(dir);
    if (!found) {
        const bubblesDir = store.findBubblesDir(dir);
        const names = bubblesDir ? store.listTracks(bubblesDir) : [];
        if (!bubblesDir || !names.length)
            throw new Error(`no bubble track found from ${dir} — start one with: switch <name>`);
        throw new Error(`current track "${store.currentName(bubblesDir)}" not found — use: switch <name> (tracks: ${names.join(', ')})`);
    }
    if (!found.track)
        throw new Error(`invalid ${found.file}: ${found.error}`);
    return found;
}
/**
 * Load an existing destination track without changing the current selection.
 *
 * @param dir Project directory or subdirectory from which to find the workspace.
 * @param name Exact track name supplied to `--to`, without the JSON extension.
 * @returns The loaded track, file location and original contents for version checking.
 * @throws If the name is invalid or the file is absent or unreadable.
 */
export function namedTrack(dir, name) {
    store.checkName(name);
    const bubblesDir = store.findBubblesDir(dir);
    const file = bubblesDir && store.trackPath(bubblesDir, name);
    if (!bubblesDir || !file || !fs.existsSync(file))
        throw new Error(`no track "${name}" — create it first: create ${name}`);
    try {
        return { file, name, bubblesDir, ...store.readTrack(file) };
    }
    catch (err) {
        throw new Error(`invalid ${file}: ${err.message}`);
    }
}
/** Build the read-only error for a closed track by name, leaving the throw to the caller. */
export function closedError(name) {
    return new Error(`track "${name}" is closed (read-only) — fork, diverge or switch to keep working`);
}
//# sourceMappingURL=active-track.js.map