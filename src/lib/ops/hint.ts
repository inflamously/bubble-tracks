// The human's notes on a bubble: three hints at most, each one added, overwritten or dropped on its own.

import {resolveBubble, type Addr, type Bubble, type Track} from '../model.js';
import {DROP_POSITION_REGEX} from '../positions.js';
import {MessageWriterService} from "../message-protocol/index.js";
import {ErrorsHint} from "../errors/hint.errors.js";

const MAX_HINTS = 3;
const HINT_REGEX = /^(?<position>\d+)(?:\s+(?<text>.+))?$/s;

/** The bubble's hints, checked to hold hint `position` (1-based). */
function hintsWith(bubble: Bubble, position: number): string[] {
    const hints = bubble.hints || [];
    if (hints[position - 1] === undefined) {
        throw new Error(`no hint ${position} on "${bubble.title}" — hint N M <text> overwrites hint M; a new hint can't start with a number`);
    }
    return hints;
}

/** The hints as numbered lines under an error. */
const listed = (hints: string[]) => hints.map((text, index) => `\n    ${index + 1}  ${text}`).join('');

/** Add a hint after the ones that are there; a fourth is refused. */
function addHint(bubble: Bubble, text: string): string {
    const hints = bubble.hints || [];
    if (hints.length >= MAX_HINTS) {
        throw new Error(`"${bubble.title}" has ${hints.length} hints, ${MAX_HINTS} at most — ask the human which one goes, then overwrite it with hint N M <text> --force, or drop it with hint N M - --force${listed(hints)}`);
    }

    bubble.hints = [...hints, text];
    return `hint ${bubble.hints.length} on "${bubble.title}": ${text}`;
}

/** Overwrite one hint in place; needs force, because the old text is gone. */
function overwriteHint(bubble: Bubble, position: number, text: string | undefined, force: boolean): string {
    const hints = hintsWith(bubble, position);
    if (!text) throw new Error(`hint ${position} needs text: hint N ${position} <text> --force overwrites it (hint N ${position} - --force drops it)`);
    const old = hints[position - 1];
    if (!force) throw new Error(`that overwrites hint ${position} on "${bubble.title}": ${old} — confirm with the human, then re-run with --force, or add a hint instead: hint N <text>`);
    hints[position - 1] = text;
    return `hint ${position} on "${bubble.title}": "${old}" → "${text}"`;
}

/** Drop one hint, with force; the field goes when it ends up empty. */
function dropHint(bubble: Bubble, position: number, force: boolean): string {
    const hints = hintsWith(bubble, position);
    if (!force) throw new Error(`that drops hint ${position} on "${bubble.title}": ${hints[position - 1]} — confirm with the human, then re-run with --force`);
    const [old] = hints.splice(position - 1, 1);
    if (!hints.length) delete bubble.hints;
    return `dropped hint ${position} on "${bubble.title}": ${old}`;
}

/** Drop every hint, with force. The boundary stays. */
function dropAllHints(bubble: Bubble, force: boolean): string {
    const hints = bubble.hints || [];
    if (!hints.length) return `no hints on "${bubble.title}" to drop`;
    const count = `${hints.length} hint${hints.length === 1 ? '' : 's'}`;
    if (!force) throw new Error(`that drops ${count} on "${bubble.title}" — confirm with the human, then re-run with --force${listed(hints)}`);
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
        MessageWriterService.throwError(ErrorsHint.ERROR_HINT_TEXT_MISSING)
    }

    if (words === '-') {
        return dropAllHints(bubble, force);
    }

    const dropPosition = DROP_POSITION_REGEX.exec(words)?.groups?.position;
    if (dropPosition !== undefined) {
        return dropHint(bubble, Number(dropPosition), force);
    }

    const match = HINT_REGEX.exec(words);
    const position = match?.groups?.position;
    const text = match?.groups?.text;

    return match ? overwriteHint(bubble, Number(position), text, force) : addHint(bubble, words);
}
