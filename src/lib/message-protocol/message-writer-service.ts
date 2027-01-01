// Collect messages and render them as text or JSON. The caller handles output.

import type {CommandMessage, MessageField, MessageWriter} from './types.js';

/** Collect command messages in insertion order. Rendering leaves the collected entries intact. */
export class MessageWriterService implements MessageWriter {

    readonly #entries: Array<[MessageField, string]> = [];

    static throwError(message: string): never {
        throw new Error(message);
    }

    writeSuccess(message: string): MessageWriterService {
        this.#entries.push(['success', message]);
        return this;
    }

    writeReason(message: string): MessageWriterService {
        this.#entries.push(['reason', message]);
        return this;
    }

    writeWarning(message: string): MessageWriterService {
        this.#entries.push(['warning', message]);
        return this;
    }

    writeError(message: string): MessageWriterService {
        this.#entries.push(['error', message]);
        return this;
    }

    writeUsage(message: string): MessageWriterService {
        this.#entries.push(['usage', message]);
        return this;
    }

    writeHint(message: string): MessageWriterService {
        this.#entries.push(['hint', message]);
        return this;
    }

    /** Keep each JSON field a string even when several extensions report the same kind of message. */
    toJSON(): CommandMessage {
        const output: CommandMessage = {};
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
    render(format: 'text' | 'json' = 'text'): string {
        if (format === 'json') {
            return JSON.stringify(this.toJSON());
        }
        return this.#entries.map(([field, message]) => `${field}: ${message}`).join('\n');
    }
}
