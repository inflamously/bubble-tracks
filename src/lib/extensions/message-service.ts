// Label extension replies with the name assigned by the registry.

import type {MessageService} from '../message-protocol/index.js';
import {ExtensionStatus} from './extensions.const.js';
import type {ExtensionResult, ExtensionResults} from './extensions.types.js';

/** Use the same label for reported results and rejected operations. */
export function formatExtensionMessage(name: string, result: ExtensionResult): string {
    const message = `[${name}] ${result.reason}`;
    return result.propose ? `${message} ${result.propose}` : message;
}

export class ExtensionMessageService {
    constructor(private readonly messageService: MessageService) {}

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

    render(): string {
        return this.messageService.render();
    }
}