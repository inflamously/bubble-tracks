// Read-only views of proposed core operations for extension handlers.

import type { Bubble, Track } from '../model.js';
import type * as ops from '../ops/index.js';

/** Track.extensions already has a recursively read-only JSON type. */
type DeepReadonly<T> = {
  readonly [Key in keyof T]: Key extends 'extensions' ? T[Key] : DeepReadonly<T[Key]>;
};

/** Catch operation renames at compile time. */
interface OperationContext {
  operation: keyof typeof ops;
}

/** Both add and insert call add(). */
interface AddContext extends OperationContext {
  operation: 'add';
  track: Track;
  bubble: Bubble;
}

interface MoveContext extends OperationContext {
  operation: 'move';
  track: Track;
  bubbles: Bubble[];
}

interface RemoveContext extends OperationContext {
  operation: 'remove';
  track: Track;
  bubbles: Bubble[];
}

/** The proposed tracks contain the bubble data. Transfers map old IDs to new ones. */
export interface MoveToContext extends OperationContext {
  operation: 'moveTo';
  source: Track;
  target: Track;
  transfers: ops.BubbleTransfer[];
  /** Only the caller's explicit --force applies to this transfer. */
  force?: boolean;
}

export type TrackOperation = AddContext | MoveContext | RemoveContext;
export type TrackSnapshot = DeepReadonly<Track>;
export type AddSnapshot = DeepReadonly<AddContext>;
export type MoveSnapshot = DeepReadonly<MoveContext>;
export type RemoveSnapshot = DeepReadonly<RemoveContext>;
export type TransferSnapshot = DeepReadonly<MoveToContext>;
export type ExtensionContext = AddSnapshot | MoveSnapshot | RemoveSnapshot | TransferSnapshot;
