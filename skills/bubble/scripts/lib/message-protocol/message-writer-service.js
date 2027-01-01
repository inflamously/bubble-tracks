// Collect messages and render them as text or JSON. The caller handles output.
/** Collect command messages in insertion order. Rendering leaves the collected entries intact. */
export class MessageWriterService {
    #entries = [];
    static throwError(message) {
        throw new Error(message);
    }
    writeSuccess(message) {
        this.#entries.push(['success', message]);
        return this;
    }
    writeReason(message) {
        this.#entries.push(['reason', message]);
        return this;
    }
    writeWarning(message) {
        this.#entries.push(['warning', message]);
        return this;
    }
    writeError(message) {
        this.#entries.push(['error', message]);
        return this;
    }
    writeUsage(message) {
        this.#entries.push(['usage', message]);
        return this;
    }
    writeHint(message) {
        this.#entries.push(['hint', message]);
        return this;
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
    /**
     * Format all messages without printing them.
     *
     * @param format `text` keeps insertion order. `json` groups repeated fields into newline-separated strings.
     * @returns The complete message block or serialized JSON object.
     */
    render(format = 'text') {
        if (format === 'json') {
            return JSON.stringify(this.toJSON());
        }
        return this.#entries.map(([field, message]) => `${field}: ${message}`).join('\n');
    }
}
