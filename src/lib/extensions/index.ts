// Public imports for the built-in extension contract and registry.

export type { AddSnapshot, ExtensionContext, MoveSnapshot, RemoveSnapshot, TransferSnapshot } from './extension-ops.types.js';
export { ExtensionStatus } from './extensions.const.js';
export type {
  BaseExtension,
  ExtensionData,
  ExtensionNamespaces,
  ExtensionResult,
  ExtensionResults,
  ExtensionUpdate,
} from './extensions.types.js';
export { ExtensionMessageService } from './message-service.js';
export { ExtensionRegistry } from './registry.js';
export { snapshotExtensionData } from './snapshot.js';
export { applyExtensionData } from './update.js';
