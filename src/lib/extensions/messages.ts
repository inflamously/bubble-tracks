// Label extension replies with the name assigned by the registry.

import type { MessageWriter } from '../communication-service/index.js';
import { ExtensionStatus } from './extensions.const.js';
import type { ExtensionResults } from './extensions.types.js';

export function extensionReason(name: string, reason: string): string {
  return `[${name}] ${reason}`;
}

/** Report each participating extension once, even on a two-track transfer. */
export function writeExtensionMessages(results: ExtensionResults, writer: MessageWriter): void {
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
