// Fork completion: a finished child releases its parent. Human-led parents wait for acceptance.

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as store from '../store.js';
import type { WorkspaceLock } from '../journaler/lock.js';
import {isTrackHybrid, type Bubble, type Track} from '../model.js';
import {closeIfDone} from './close.js';
import {linked, parentOf} from './follow.js';
import {hasTrackBubblesDone, isTrackClosed} from "../tracks/utils.js";
import { ErrorsLinks } from '../errors/links.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';

/**
 * Check whether a bubble can finish without abandoning a fork.
 *
 * @param file Path of the track containing the source bubble.
 * @param bubble Bubble whose optional fork is checked.
 * @param options Set `force` to allow a missing child file. An existing unfinished fork still blocks completion.
 * @throws If the fork is unreadable, unfinished or missing without confirmation.
 */
export function checkForkFinished(file: string, bubble: Bubble, {force = false}: { force?: boolean } = {}): void {
    if (!bubble.fork) return;
    const childFile = linked(file, bubble.fork);
    if (!fs.existsSync(childFile)) {
        if (force) return;
        MessageWriterService.throwError(ErrorsLinks.ERROR_FORK_MISSING(bubble.title, bubble.fork));
    }
    const track = store.loadTrack(childFile)
    if (!isTrackClosed(track) && !hasTrackBubblesDone(track)) {
        MessageWriterService.throwError(ErrorsLinks.ERROR_FORK_UNFINISHED(bubble.title, bubble.fork));
    }
}

/** Would accepting this bubble finish the track? Its position can change while a fork is open. */
function finishesTrack(track: Track, bubble: Bubble): boolean {
    return track.bubbles.every(b => b === bubble || b.state === 'done');
}

/** Preview and completion follow the same links, up to and including the first human-led parent. */
function* affectedParents(childFile: string, child: Track, recovering = false) {
    const seen = new Set([path.resolve(childFile)]);
    for (let file = childFile, track = child; track.parent;) {
        const p = parentOf(file, track, {includeClosed: recovering});
        if (!p || seen.has(p.file)) return;
        if (p.bubble.state === 'done' && !recovering) return;
        if (p.track.closed && p.bubble.state !== 'done') return;
        seen.add(p.file);
        const parentFile = path.relative(path.dirname(childFile), p.file).split(path.sep).join('/');
        const waits = isTrackHybrid(p.track);
        yield {...p, parentFile, waits};
        if (waits || !finishesTrack(p.track, p.bubble)) return;
        file = p.file;
        track = p.track;
    }
}

/**
 * Preview the first parent that would need separate human acceptance after this fork finishes.
 *
 * @param file Path of the child track under review.
 * @param track Loaded child whose parent chain may be affected.
 * @param active Active bubble object from that track, compared by identity.
 * @returns A review notice, or `undefined` if no such parent can be identified.
 */
export function parentReviewAfterFork(file: string, track: Track, active: Bubble): string | undefined {
    if (!track.parent || !finishesTrack(track, active)) return undefined;
    try {
        for (const p of affectedParents(file, track)) {
            if (p.waits) return `parent "${p.bubble.title}" in ${p.parentFile} will need separate human acceptance`;
        }
    } catch {
        /* A broken parent link should not prevent review of the child's work. */
    }
    return undefined;
}

/**
 * Follow a completed fork up the parent chain and save eligible completions. Stop at a Hybrid parent.
 *
 * @param lock Workspace lock shared with the child save.
 * @param childFile Path for resolving the initial parent link.
 * @param child Finished or closed child track. An unfinished open track has no effect.
 * @param options Use `recovering` to follow already saved completions after an interrupted write.
 * @returns Completion messages and any request for separate human acceptance.
 */
export function popFinishedParents(lock: WorkspaceLock, childFile: string, child: Track, {recovering = false} = {}): string[] {
    if (!isTrackClosed(child) && !hasTrackBubblesDone(child)) {
        return [];
    }
    const msgs: string[] = [];
    for (const p of affectedParents(childFile, child, recovering)) {
        if (p.waits) {
            const position = p.track.bubbles.indexOf(p.bubble) + 1;
            msgs.push(`fork finished — parent #${position} "${p.bubble.title}" in ${p.parentFile} stays open for human acceptance. Review it when active.`);
            break;
        }
        // A previous attempt can have saved this parent but not yet closed it.
        if (p.bubble.state !== 'done') {
            p.bubble.state = 'done';
            store.saveLockedTrack(lock, p.file, p.track);
            msgs.push(`fork finished — popped "${p.bubble.title}" in ${p.parentFile}`);
        }
        msgs.push(...closeIfDone(lock, p.file, p.track));
    }
    return msgs;
}

/**
 * Close a finished track and follow completed forks up to the first parent awaiting human acceptance.
 *
 * @param lock Workspace lock shared with the original save and any parent updates.
 * @param file Path of the track whose active bubble was just saved.
 * @param track Track after marking the bubble done.
 * @param options Set `recovering` when resuming an interrupted checkpoint.
 * @returns Messages for any closures, parent completions or outstanding acceptance.
 */
export function finishBubble(lock: WorkspaceLock, file: string, track: Track, {recovering = false} = {}): string[] {
    return [...closeIfDone(lock, file, track), ...popFinishedParents(lock, file, track, {recovering})];
}
