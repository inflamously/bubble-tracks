// Valid names and result statuses for built-in extensions.

export enum ExtensionStatus {
  Success = 'success',
  Warn = 'warn',
  Error = 'error',
}

export const EXTENSION_NAME = /^[a-z][a-z0-9-]*$/;
