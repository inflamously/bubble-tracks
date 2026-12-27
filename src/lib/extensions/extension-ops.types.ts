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

/** moveTo() assigns new local IDs, so keep each original paired with its copy. */
export interface MoveToContext extends OperationContext {
  operation: 'moveTo';
  source: Track;
  target: Track;
  transfers: { original: Bubble; copy: Bubble }[];
}

export type TrackOperation = AddContext | MoveContext | RemoveContext;
export type TrackSnapshot = DeepReadonly<Track>;
export type TransferSnapshot = DeepReadonly<MoveToContext>;
export type ExtensionContext = DeepReadonly<TrackOperation> | TransferSnapshot;
