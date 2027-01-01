// Errors when adding, overwriting or dropping numbered hints.
import { CONFIRM_FORCE, numberedList } from './shared.js';
export const ErrorsHint = {
    ERROR_HINT_TEXT_MISSING: 'hint needs text (or with --force: M - to drop hint M, - to drop all)',
    ERROR_HINT_NOT_FOUND: (position, title) => `no hint ${position} on "${title}" — hint N M <text> overwrites hint M; a new hint can't start with a number`,
    ERROR_HINT_LIMIT: (title, hints, limit) => `"${title}" has ${hints.length} hints, ${limit} at most — ask the human which one goes, then overwrite it with hint N M <text> --force, or drop it with hint N M - --force${numberedList(hints)}`,
    ERROR_HINT_REPLACEMENT_MISSING: (position) => `hint ${position} needs text: hint N ${position} <text> --force overwrites it (hint N ${position} - --force drops it)`,
    ERROR_HINT_OVERWRITE_CONFIRM: (position, title, old) => `that overwrites hint ${position} on "${title}": ${old} — ${CONFIRM_FORCE}, or add a hint instead: hint N <text>`,
    ERROR_HINT_DROP_CONFIRM: (position, title, old) => `that drops hint ${position} on "${title}": ${old} — ${CONFIRM_FORCE}`,
    ERROR_HINT_DROP_ALL_CONFIRM: (count, title, hints) => `that drops ${count} on "${title}" — ${CONFIRM_FORCE}${numberedList(hints)}`,
};
