// Load the current track or a named track without switching between them.
import * as fs from 'node:fs';
import * as store from '../store.js';
import { ErrorsStore } from '../errors/store.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
/** Load the current track starting at a project directory. Throw if the pointer or track cannot be resolved. */
export function activeTrack(dir) {
    const found = store.findTrack(dir);
    if (!found) {
        const bubblesDir = store.findBubblesDir(dir);
        const names = bubblesDir ? store.listTracks(bubblesDir) : [];
        if (!bubblesDir || !names.length) {
            MessageWriterService.throwError(ErrorsStore.ERROR_TRACK_DIRECTORY_MISSING(dir));
        }
        MessageWriterService.throwError(ErrorsStore.ERROR_CURRENT_TRACK_MISSING(store.currentName(bubblesDir), names));
    }
    if (!found.track) {
        MessageWriterService.throwError(ErrorsStore.ERROR_TRACK_INVALID(found.file, found.error));
    }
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
    if (!bubblesDir || !file || !fs.existsSync(file)) {
        MessageWriterService.throwError(ErrorsStore.ERROR_TARGET_TRACK_MISSING(name));
    }
    try {
        return { file, name, bubblesDir, ...store.readTrack(file) };
    }
    catch (err) {
        MessageWriterService.throwError(ErrorsStore.ERROR_TRACK_INVALID(file, err.message));
    }
}
