// Label extension replies with the name assigned by the registry.

import {MessageService, MessageWriter} from '../message-protocol/index.js';
import {ExtensionStatus} from './extensions.const.js';
import type {ExtensionResults} from './extensions.types.js';

export class ExtensionMessageService {

    private messageService: MessageService;

    constructor(messageService: MessageService) {
        this.messageService = messageService
    }

    writeExtensionResults(results: ExtensionResults): ExtensionMessageService {
        for (const [name, result] of results) {
            const message = `[${name}] ${result.reason} ${result.propose ?? ''}`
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

        return this
    }

    render(): string {
        return this.messageService.render()
    }
}