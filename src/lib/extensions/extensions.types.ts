// Built-in extension hooks, results and namespace data.

import type {
    AddSnapshot,
    ExtensionContext,
    MoveSnapshot,
    RemoveSnapshot,
    TransferSnapshot
} from './extension-ops.types.js';
import type {ExtensionStatus} from './extensions.const.js';

export type {ExtensionContext};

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
    readonly transfers: TransferSnapshot['transfers'];
}

export interface ExtensionResult {
    readonly status: ExtensionStatus;
    readonly reason: string;
    /** A suggestion for human review. The core never executes this text. */
    readonly propose?: string;
    /** A complete replacement for this extension's own namespace. */
    readonly data?: ExtensionData;
    /** A transfer can update either track independently. */
    readonly sourceData?: ExtensionData;
    readonly targetData?: ExtensionData;
}

export type ExtensionResults = ReadonlyMap<string, ExtensionResult>;
export type ExtensionHook<T extends ExtensionContext> = (context: T) => ExtensionResult;

export interface BaseExtension {
    readonly name: string;
    /** Only run hooks when a participating track has this extension's namespace. */
    readonly requiresNamespace?: boolean;
    /** Throw if this extension's data is invalid for the current bubble IDs. */
    readonly validate?: (data: ExtensionData, ids: BubbleIds) => void;
    readonly onAdd?: ExtensionHook<AddSnapshot>;
    readonly onMove?: ExtensionHook<MoveSnapshot>;
    readonly onRemove?: ExtensionHook<RemoveSnapshot>;
    readonly onMoveTo?: ExtensionHook<TransferSnapshot>;
}
