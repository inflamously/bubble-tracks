// Opt-in Git identity. Track startup can suggest enablement. Only git enable opts in.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { enableGitData } from './state.js';
import { ErrorsGitIdentity } from '../../errors/git-identity.errors.js';
import { MessageWriterService } from '../../message-protocol/index.js';
const GIT_DIR_PREFIX = 'gitdir: ';
/** A linked worktree's .git file contains one line, e.g. "gitdir: ../main/.git/worktrees/docs". */
function pointsToGitDirectory(marker) {
    const contents = fs.readFileSync(marker, 'utf8');
    const line = contents.trim();
    if (!line.startsWith(GIT_DIR_PREFIX)) {
        return false;
    }
    const directory = line.slice(GIT_DIR_PREFIX.length);
    if (directory.includes('\n') || directory.includes('\r')) {
        return false;
    }
    // Relative paths start at the folder containing the .git file.
    const gitDir = path.resolve(path.dirname(marker), directory);
    if (!fs.existsSync(gitDir)) {
        return false;
    }
    return fs.statSync(gitDir).isDirectory();
}
/** Search from the track's project, even when the command ran in a nested checkout. */
function inWorkTree(dir) {
    for (;;) {
        const marker = path.join(dir, '.git');
        if (fs.existsSync(marker)) {
            const stat = fs.statSync(marker);
            if (stat.isDirectory()) {
                return true;
            }
            if (!stat.isFile()) {
                return false;
            }
            return pointsToGitDirectory(marker);
        }
        const parent = path.dirname(dir);
        if (parent === dir) {
            return false;
        }
        dir = parent;
    }
}
/**
 * Decide whether to offer Git without interrupting the current command.
 *
 * @param track Candidate track. Drafts, closed tracks and tracks already using Git are excluded.
 * @param bubblesDir The project's `.bubble-tracks` directory.
 * @returns True for an eligible working tree. Missing or unreadable Git markers suppress the offer.
 */
export function shouldSuggestGit(track, bubblesDir) {
    if (track.extensions?.git || track.closed || track.draft) {
        return false;
    }
    try {
        return inWorkTree(path.dirname(bubblesDir));
    }
    catch {
        return false;
    }
}
/**
 * Prepare local IDs and Git UUIDs without changing branches or writing the track.
 *
 * @param track Loaded track whose existing identities should be kept.
 * @param bubblesDir Project's `.bubble-tracks` directory. Its parent must be in a Git working tree.
 * @returns A track to save, or the same object if all identities are present.
 */
export function enableGit(track, bubblesDir) {
    if (!inWorkTree(path.dirname(bubblesDir))) {
        MessageWriterService.throwError(ErrorsGitIdentity.ERROR_GIT_WORK_TREE_REQUIRED);
    }
    return enableGitData(track);
}
