// Collect messages and render them as text or JSON. The caller handles output.
export class CommunicationService {
    #entries = [];
    writeSuccess(message) {
        this.#entries.push(['success', message]);
    }
    writeReason(message) {
        this.#entries.push(['reason', message]);
    }
    writeWarning(message) {
        this.#entries.push(['warning', message]);
    }
    writeError(message) {
        this.#entries.push(['error', message]);
    }
    writeUsage(message) {
        this.#entries.push(['usage', message]);
    }
    writeHint(message) {
        this.#entries.push(['hint', message]);
    }
    /** Keep each JSON field a string even when several extensions report the same kind of message. */
    toJSON() {
        const output = {};
        for (const [field, message] of this.#entries) {
            const previous = output[field];
            output[field] = previous === undefined ? message : `${previous}\n${message}`;
        }
        return output;
    }
    /** Text follows the order in which the operation reported each message. */
    render(format = 'text') {
        if (format === 'json') {
            return JSON.stringify(this.toJSON());
        }
        return this.#entries.map(([field, message]) => `${field}: ${message}`).join('\n');
    }
}
