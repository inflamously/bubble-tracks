// Built-in extension handlers, results and storage contracts.

import type { ExtensionContext } from './extension-ops.types.js';
import type { ExtensionStatus } from './extensions.const.js';

export type { ExtensionContext };

type JsonValue = null | boolean | number | string | readonly JsonValue[] | ExtensionData;

export interface ExtensionData {
  readonly [key: string]: JsonValue;
}

export type ExtensionNamespaces = Readonly<Record<string, ExtensionData>>;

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

export interface ExtensionResult {
  readonly status: ExtensionStatus;
  readonly reason: string;
  /** A complete replacement for this extension's own namespace. */
  readonly data?: ExtensionData;
  /** A transfer can update either track independently. */
  readonly sourceData?: ExtensionData;
  readonly targetData?: ExtensionData;
}

export interface Extension {
  readonly name: string;
  readonly validate?: ExtensionStorage['validate'];
  /** Review the proposed operation and return a result for the core to apply. */
  readonly main: (context: ExtensionContext) => ExtensionResult;
}
