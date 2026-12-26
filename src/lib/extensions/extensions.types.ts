// Types for built-in extensions and their read-only views of core operations.

import type { Bubble, Track } from '../model.js';
import type * as ops from '../ops/index.js';
import type { ExtensionStatus } from './extensions.const.js';

type DeepReadonly<T> = {
  readonly [Key in keyof T]: DeepReadonly<T[Key]>;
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

/** moveTo() assigns new local IDs, so keep each original paired with its copy. */
interface MoveToContext extends OperationContext {
  operation: 'moveTo';
  source: Track;
  target: Track;
  transfers: { original: Bubble; copy: Bubble }[];
}

export type ExtensionContext = DeepReadonly<AddContext | MoveContext | MoveToContext>;

export interface ExtensionResult {
  readonly status: ExtensionStatus;
  readonly reason: string;
}

export interface Extension {
  readonly name: string;
  readonly main: (context: ExtensionContext) => ExtensionResult;
}
