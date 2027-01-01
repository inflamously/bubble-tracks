// The human's notes on a bubble: three hints at most, each one added, overwritten or dropped on its own.

import {ErrorsHint} from '../errors/hint.errors.js';
import {MessageWriterService} from '../message-protocol/index.js';
import {resolveBubble, type Addr, type Bubble, type Track, TrackHint} from '../model.js';
import {DROP_POSITION_REGEX} from '../positions.js';

const MAX_HINTS = 3;
const HINT_REGEX = /^(?<position>\d+)(?:\s+(?<text>.+))?$/s;

/** Get the hints and the text at the requested one-based position. */
function hintsWithLegacy(bubble: Bubble, position: number) {
    const hints = bubble.hints || [];
    const old = hints[position - 1];
    if (old === undefined) {
        MessageWriterService.throwError(ErrorsHint.ERROR_HINT_NOT_FOUND(position, bubble.title));
    }
    return {hints, old};
}

/** Add a hint after the ones that are there; a fourth is refused. */
function addHintLegacy(bubble: Bubble, text: string): string {
    const hints = bubble.hints || [];
    if (hints.length >= MAX_HINTS) {
        MessageWriterService.throwError(ErrorsHint.ERROR_HINT_LIMIT(bubble.title, hints, MAX_HINTS));
    }

    bubble.hints = [...hints, text];
    return `hint ${bubble.hints.length} on "${bubble.title}": ${text}`;
}

/** Overwrite one hint in place; needs force, because the old text is gone. */
function overwriteHintLegacy(bubble: Bubble, position: number, text: string | undefined, force: boolean): string {
    const {hints, old} = hintsWithLegacy(bubble, position);
    if (!text) {
        MessageWriterService.throwError(ErrorsHint.ERROR_HINT_REPLACEMENT_MISSING(position));
    }
    if (!force) {
        MessageWriterService.throwError(ErrorsHint.ERROR_HINT_OVERWRITE_CONFIRM(position, bubble.title, old));
    }
    hints[position - 1] = text;
    return `hint ${position} on "${bubble.title}": "${old}" → "${text}"`;
}

/** Drop one hint, with force; the field goes when it ends up empty. */
function dropHintLegacy(bubble: Bubble, position: number, force: boolean): string {
    const {hints, old} = hintsWithLegacy(bubble, position);
    if (!force) {
        MessageWriterService.throwError(ErrorsHint.ERROR_HINT_DROP_CONFIRM(position, bubble.title, old));
    }
    hints.splice(position - 1, 1);
    if (!hints.length) delete bubble.hints;
    return `dropped hint ${position} on "${bubble.title}": ${old}`;
}

/** Drop every hint, with force. The boundary stays. */
function dropAllHintsLegacy(bubble: Bubble, force: boolean): string {
    const hints = bubble.hints || [];
    if (!hints.length) return `no hints on "${bubble.title}" to drop`;
    const count = `${hints.length} hint${hints.length === 1 ? '' : 's'}`;
    if (!force) {
        MessageWriterService.throwError(ErrorsHint.ERROR_HINT_DROP_ALL_CONFIRM(count, bubble.title, hints));
    }
    delete bubble.hints;
    return `dropped ${count} on "${bubble.title}"`;
}

/**
 * Edit the numbered notes in `bubble.hints` in place. This operation does not write `track.hints`.
 *
 * @param track Track containing the bubble to edit.
 * @param addr One-based bubble position, or `undefined` for the active bubble.
 * @param words Text to append, `M text` to overwrite hint M, `M -` to drop it, or `-` to drop all.
 *   M is a one-based position within this bubble. A leading number on its own needs replacement text.
 * @param options Set `force` to allow overwrites and deletions. The CLI supplies it automatically on drafts.
 * @returns A message describing the edit, ready for the CLI to print.
 * @throws If the address or hint is missing, a fourth hint would be added, or a required confirmation is absent.
 * @example
 * lib.ops.hint(track, 3, 'Keep the original wording');
 * lib.ops.hint(track, 3, '1 Keep the exact wording', { force: true });
 */
export function hint(track: Track, addr: Addr, words: string, {force = false}: { force?: boolean } = {}): string {
    const {bubble} = resolveBubble(track, addr);

    if (!words) {
        MessageWriterService.throwError(ErrorsHint.ERROR_HINT_TEXT_MISSING);
    }

    if (words === '-') {
        return dropAllHintsLegacy(bubble, force);
    }

    const dropPosition = DROP_POSITION_REGEX.exec(words)?.groups?.position;
    if (dropPosition !== undefined) {
        return dropHintLegacy(bubble, Number(dropPosition), force);
    }

    const match = HINT_REGEX.exec(words);
    const position = match?.groups?.position;
    const text = match?.groups?.text;

    return match ? overwriteHintLegacy(bubble, Number(position), text, force) : addHintLegacy(bubble, words);
}

function findHint(track: Track, id: number): TrackHint | undefined {
    return track.hints?.find(hint => hint.id === id)
}

function addHint(track: Track, bubbleAddr: Addr): Track {
    const hint = findHint(track, -1) // TODO

    const {bubble} = resolveBubble(track, bubbleAddr)

    if (!hint) {
        return {
            ...track,
            hints: [
                ...track.hints ?? [], {
                    hint: '',
                    id: 0,
                    type: 'agent',
                    createdAt: new Date().toISOString(),
                    bubbleId: bubble.id,
                } satisfies TrackHint
            ]
        }
    }

    return track
}

export const TrackHints = {
    addHintLegacy
}