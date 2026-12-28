// Label extension replies with the name assigned by the registry.
import { ExtensionStatus } from './extensions.const.js';
/** Use the same label for reported results and rejected operations. */
export function formatExtensionMessage(name, result) {
    const message = `[${name}] ${result.reason}`;
    return result.propose ? `${message} ${result.propose}` : message;
}
export class ExtensionMessageService {
    messageService;
    constructor(messageService) {
        this.messageService = messageService;
    }
    writeExtensionResults(results) {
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
    render() {
        return this.messageService.render();
    }
}
