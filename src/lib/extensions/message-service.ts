// Label extension replies with the name assigned by the registry.

import type {MessageWriterService} from '../message-protocol/index.js';
import {ExtensionStatus} from './extensions.const.js';
import type {ExtensionResult, ExtensionResults} from './extensions.types.js';

/**
 * Format a hook's reply for both accepted and rejected operations.
 *
 * @param name Extension label assigned by the registry.
 * @param result Reply containing the reason and any suggested action.
 * @returns A labelled message with the suggestion included as text.
 */
export function formatExtensionMessage(name: string, result: ExtensionResult): string {
    const message = `[${name}] ${result.reason}`;
    return result.propose ? `${message} ${result.propose}` : message;
}

/** Collect extension replies in registration order for the CLI's message block. */
export class ExtensionMessageService {
    constructor(private readonly messageService: MessageWriterService) {}

    /** Append each labelled reply to the shared message service and return this formatter for chaining. */
    writeExtensionResults(results: ExtensionResults): ExtensionMessageService {
        for (const [name, result] of results) {
            const message = formatExtensionMessage(name, result);
            switch (result.status) {
                case ExtensionStatus.Success:
                    this.messageService.writeSuccess(message);
                    break;
                case ExtensionStatus.Warn:
                    this.messageService.writeWarning(message);
                    break;
                case ExtensionStatus.Error:
                    this.messageService.writeError(message);
                    break;
            }
        }

        return this;
    }

    /** Return all collected messages as text without writing to the console. */
    render(): string {
        return this.messageService.render();
    }
}