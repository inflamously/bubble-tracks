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

type JsonValue = null | boolean | number | string | readonly JsonValue[] | ExtensionData;

export interface ExtensionData {
  readonly [key: string]: JsonValue;
}

export type ExtensionNamespaces = Readonly<Record<string, ExtensionData>>;

export interface IncomingBubbles {
  readonly source: Track;
  readonly copies: ReadonlyMap<Bubble, Bubble>;
}

export type BubbleIds = readonly (number | undefined)[];

export interface ExtensionUpdate {
  readonly data: ExtensionData;
  readonly ids: BubbleIds;
  readonly source?: ExtensionData;
  readonly copies: readonly { readonly original?: number; readonly copy?: number }[];
}

export interface ExtensionStorage {
  /** Throw if this extension’s data is invalid for the current bubble IDs. */
  readonly validate: (data: ExtensionData, ids: BubbleIds) => void;
  /** Return replacement data for this extension using the frozen input. */
  readonly update: (input: ExtensionUpdate) => ExtensionData;
}

export type StorageHandlers = ReadonlyMap<string, ExtensionStorage>;

export interface ExtensionResult {
  readonly status: ExtensionStatus;
  readonly reason: string;
  /** A complete replacement for this extension's own namespace. */
  readonly data?: ExtensionData;
}

export interface Extension {
  readonly name: string;
  /** Review the proposed operation and return a result for the core to apply. */
  readonly main: (context: ExtensionContext) => ExtensionResult;
}
