// Collect messages and render them as text or JSON. The caller handles output.

import type { CommandMessage, MessageField, MessageWriter } from './communication.types.js';

export class CommunicationService implements MessageWriter {
  readonly #entries: Array<[MessageField, string]> = [];

  writeSuccess(message: string): void {
    this.#entries.push(['success', message]);
  }

  writeReason(message: string): void {
    this.#entries.push(['reason', message]);
  }

  writeWarning(message: string): void {
    this.#entries.push(['warning', message]);
  }

  writeError(message: string): void {
    this.#entries.push(['error', message]);
  }

  writeUsage(message: string): void {
    this.#entries.push(['usage', message]);
  }

  writeHint(message: string): void {
    this.#entries.push(['hint', message]);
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

  /** Text follows the order in which the operation reported each message. */
  render(format: 'text' | 'json' = 'text'): string {
    if (format === 'json') {
      return JSON.stringify(this.toJSON());
    }
    return this.#entries.map(([field, message]) => `${field}: ${message}`).join('\n');
  }
}
