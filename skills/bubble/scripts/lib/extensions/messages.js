// Label extension replies with the name assigned by the registry.
import { ExtensionStatus } from './extensions.const.js';
export function extensionReason(name, reason) {
    return `[${name}] ${reason}`;
}
/** Report each participating extension once, even on a two-track transfer. */
export function writeExtensionMessages(results, writer) {
    for (const [name, result] of results) {
        const message = extensionReason(name, result.reason);
        switch (result.status) {
            case ExtensionStatus.Success:
                writer.writeSuccess(message);
                break;
            case ExtensionStatus.Warn:
                writer.writeWarning(message);
                break;
            case ExtensionStatus.Error:
                writer.writeError(message);
                break;
        }
    }
}
