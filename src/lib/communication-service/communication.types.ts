// Message fields and the writer interface available to operations.

export interface CommandMessage {
  success?: string;
  reason?: string;
  warning?: string;
  error?: string;
  usage?: string;
  hint?: string;
}

export type MessageField = keyof CommandMessage;

/** Reporting an error leaves the decision to stop with the caller. */
export interface MessageWriter {
  writeSuccess(message: string): void;
  writeReason(message: string): void;
  writeWarning(message: string): void;
  writeError(message: string): void;
  writeUsage(message: string): void;
  writeHint(message: string): void;
}
