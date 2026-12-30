// Fork completion: a finished child releases its parent. Human-led parents wait for acceptance.

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as store from '../store.js';
import type { WorkspaceLock } from '../journaler/lock.js';
import {isTrackHybrid, type Bubble, type Track} from '../model.js';
import {closeIfDone} from './close.js';
import {linked, parentOf} from './follow.js';
import {hasTrackBubblesDone, isTrackClosed} from "../tracks/utils.js";

/** Throw if `bubble` has a fork that isn't finished yet; a missing child file needs `force`. */
export function checkForkFinished(file: string, bubble: Bubble, {force = false}: { force?: boolean } = {}): void {
    if (!bubble.fork) return;
    const childFile = linked(file, bubble.fork);
    if (!fs.existsSync(childFile)) {
        if (force) return;
        throw new Error(`"${bubble.title}" waits for its fork ${bubble.fork}, which is missing — re-run with --force to pop it anyway`);
    }
    const track = store.loadTrack(childFile)
    if (!isTrackClosed(track) && !hasTrackBubblesDone(track)) {
        throw new Error(`"${bubble.title}" waits for its fork ${bubble.fork} — finish that track first (switch to it)`);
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

/** What a final review should say about the first parent that will need separate acceptance. */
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

/** Follow finished forks up the chain. Stop before changing the first human-led parent. */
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

/** Once the active bubble is saved, finish its track before walking up to its parents. */
export function finishBubble(lock: WorkspaceLock, file: string, track: Track, {recovering = false} = {}): string[] {
    return [...closeIfDone(lock, file, track), ...popFinishedParents(lock, file, track, {recovering})];
}
