// Agent settings files (Claude / Codex / Gemini JSON): read them, and swap in our fog-gate hook.
import { readText } from './io.js';
/** Parse an agent's JSON settings. Missing or blank files yield empty settings. Invalid JSON throws. */
export function readSettings(file) {
    const text = readText(file)?.trim();
    if (!text)
        return {};
    try {
        return JSON.parse(text);
    }
    catch (err) {
        throw new Error(`${file} is not plain JSON (${err.message}) — add the entry by hand`);
    }
}
const isFogGate = (group) => (group.hooks || []).some((h) => String(h.command || '').includes('fog-gate.js'));
/**
 * Replace fog-gate groups for one event while preserving unrelated groups and settings.
 *
 * @param settings Loaded settings object to update in place.
 * @param event Agent hook event, such as `PreToolUse` or `BeforeTool`.
 * @param entry Complete replacement group, including matcher and hook commands.
 * @returns The same settings object, ready for the caller to write.
 */
export function upsertHook(settings, event, entry) {
    settings.hooks ??= {};
    settings.hooks[event] = [...(settings.hooks[event] || []).filter((g) => !isFogGate(g)), entry];
    return settings;
}
