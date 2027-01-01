// What research found for a bubble: guides or tips with their source, noted while running the research workflow.
import { ErrorsFinding } from '../errors/finding.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';
import { resolveBubble } from '../model.js';
import { DROP_POSITION_REGEX } from '../positions.js';
/**
 * Append or remove research findings on one bubble.
 *
 * @param track Track to update in place.
 * @param addr One-based bubble position, or `undefined` for the active bubble.
 * @param text Finding with its source, `M -` to drop the Mth finding (one-based), or `-` to drop all.
 * @returns A message describing the addition or deletion.
 */
export function finding(track, addr, text) {
    const { bubble: b } = resolveBubble(track, addr);
    if (!text) {
        MessageWriterService.throwError(ErrorsFinding.ERROR_FINDING_TEXT_MISSING);
    }
    const findings = b.findings || [];
    if (text === '-') {
        delete b.findings;
        if (!findings.length)
            return `no findings on "${b.title}" to drop`;
        return `dropped ${findings.length} finding${findings.length === 1 ? '' : 's'} on "${b.title}"`;
    }
    const dropPosition = DROP_POSITION_REGEX.exec(text)?.groups?.position;
    if (dropPosition !== undefined) {
        const n = Number(dropPosition);
        if (!findings[n - 1]) {
            MessageWriterService.throwError(ErrorsFinding.ERROR_FINDING_NOT_FOUND(n, b.title));
        }
        const [old] = findings.splice(n - 1, 1);
        if (findings.length)
            b.findings = findings;
        else
            delete b.findings;
        return `dropped finding ${n} on "${b.title}": ${old}`;
    }
    b.findings = [...findings, text];
    return `finding ${b.findings.length} on "${b.title}": ${text}`;
}
