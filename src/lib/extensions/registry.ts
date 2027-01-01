// Register built-in extensions and dispatch each operation against one shared snapshot.

import type * as lib from '../index.js';
import type {ExtensionContext, TrackOperation} from './extension-ops.types.js';
import {EXTENSION_NAME} from './extensions.const.js';
import type {BaseExtension, ExtensionHook, ExtensionResult, ExtensionResults} from './extensions.types.js';
import {snapshot} from './snapshot.js';
import {applyExtensionData} from './update.js';
import {checkExtensionResult} from './validate.js';
import { ErrorsExtensions } from '../errors/extensions.errors.js';
import { MessageWriterService } from '../message-protocol/index.js';

type WriteTrackCallback = (track: lib.Track, results: ExtensionResults) => void;
type WriteTransfer = (source: lib.Track, target: lib.Track, results: ExtensionResults) => void;

const EXTENSION_METHODS = ['onAdd', 'onMove', 'onRemove', 'onMoveTo'] as const;

/** Keep a local copy of each extension's functions in registration order. */
export class ExtensionRegistry {
    readonly #extensions: BaseExtension[] = [];

    /** Register handlers in order and reject duplicate names. */
    constructor(extensions: readonly BaseExtension[]) {
        for (const extension of extensions) {
            const {name} = extension;
            if (typeof name !== 'string' || !EXTENSION_NAME.test(name)) {
                MessageWriterService.throwError(ErrorsExtensions.ERROR_EXTENSION_NAME_INVALID(name));
            }
            if (this.#extensions.some(extension => extension.name === name)) {
                MessageWriterService.throwError(ErrorsExtensions.ERROR_EXTENSION_DUPLICATE(name));
            }
            this.#extensions.push(ExtensionRegistry.#captureHooks(extension));
        }
    }

    /** Capture the original methods while preserving their class instance. */
    static #captureHooks(extension: BaseExtension): BaseExtension {
        const {name, requiresNamespace = false, validate, onAdd, onMove, onRemove, onMoveTo} = extension;
        for (const key of EXTENSION_METHODS) {
            if (extension[key] !== undefined && typeof extension[key] !== 'function') {
                MessageWriterService.throwError(ErrorsExtensions.ERROR_HOOK_INVALID(name, key));
            }
        }
        if (!EXTENSION_METHODS.some(key => extension[key])) {
            MessageWriterService.throwError(ErrorsExtensions.ERROR_HOOK_MISSING(name));
        }

        return {
            name,
            requiresNamespace,
            ...(validate && {validate: validate.bind(extension)}),
            ...(onAdd && {onAdd: onAdd.bind(extension)}),
            ...(onMove && {onMove: onMove.bind(extension)}),
            ...(onRemove && {onRemove: onRemove.bind(extension)}),
            ...(onMoveTo && {onMoveTo: onMoveTo.bind(extension)}),
        };
    }

    /** A transfer can involve an enabled namespace on just one side. */
    static #hasNamespace(context: ExtensionContext, name: string): boolean {
        if (context.operation === 'moveTo') {
            return context.source.extensions?.[name] !== undefined || context.target.extensions?.[name] !== undefined;
        }
        return context.track.extensions?.[name] !== undefined;
    }

    /** Capture the response before the next handler runs. The registry supplies the name. */
    static #handleExtensionResult(name: string, result: ExtensionResult, operation: ExtensionContext['operation']): ExtensionResult {
        checkExtensionResult(name, result);
        const {status, reason, propose, data, sourceData, targetData} = result;
        const message = propose === undefined ? {status, reason} : {status, reason, propose};

        if (operation === 'moveTo') {
            if (data !== undefined) {
                MessageWriterService.throwError(ErrorsExtensions.ERROR_MOVE_TO_DATA_INVALID(name));
            }
            return {
                ...message,
                ...(sourceData !== undefined && {sourceData: structuredClone(sourceData)}),
                ...(targetData !== undefined && {targetData: structuredClone(targetData)}),
            };
        }

        if (sourceData !== undefined || targetData !== undefined) {
            MessageWriterService.throwError(ErrorsExtensions.ERROR_TRANSFER_DATA_UNEXPECTED(name));
        }
        if (data !== undefined) {
            return {...message, data: structuredClone(data)};
        }
        return message;
    }

    /** Run at most one handler per extension against the same frozen snapshot. */
    #runHooks<T extends ExtensionContext>(
        context: T,
        select: (extension: BaseExtension) => ExtensionHook<T> | undefined,
    ): ExtensionResults {
        const results = new Map<string, ExtensionResult>();
        if (this.#extensions.length === 0) {
            return results;
        }

        const contextSnapshot = snapshot(context);

        for (const extension of this.#extensions) {
            const {name, requiresNamespace} = extension;
            const hook = select(extension);
            if (!hook || (requiresNamespace && !ExtensionRegistry.#hasNamespace(contextSnapshot, name))) {
                continue;
            }
            const result = hook(contextSnapshot);
            results.set(name, ExtensionRegistry.#handleExtensionResult(name, result, context.operation));
        }
        return results;
    }

    /**
     * Run the matching hooks in registration order against a single frozen copy.
     *
     * @param context Proposed operation and its resulting track or pair of tracks.
     * @returns Validated replies keyed by extension name. No changes are applied or saved here.
     */
    dispatch(context: ExtensionContext): ExtensionResults {
        switch (context.operation) {
            case 'add':
                return this.#runHooks(context, extension => extension.onAdd);
            case 'move':
                return this.#runHooks(context, extension => extension.onMove);
            case 'remove':
                return this.#runHooks(context, extension => extension.onRemove);
            case 'moveTo':
                return this.#runHooks(context, extension => extension.onMoveTo);
        }
    }

    /** Hand the writer the validated track and the replies for this operation. */
    #commitTrackOperation(context: TrackOperation, write: WriteTrackCallback): void {
        const results = this.dispatch(context);
        const track = applyExtensionData(context.track, results, 'data', this.#extensions);
        write(track, results);
    }

    /**
     * Run hooks for an append or insertion and pass the validated result to the writer.
     *
     * @param proposal Result of `lib.ops.add`, including the new bubble.
     * @param write Called with the updated track and extension replies after validation succeeds.
     */
    onAdd({track, bubble}: ReturnType<typeof lib.ops.add>, write: WriteTrackCallback): void {
        this.#commitTrackOperation({operation: 'add', track, bubble}, write);
    }

    /**
     * Run hooks for a reorder and pass the validated result to the writer.
     *
     * @param proposal Result of `lib.ops.move`, including the moved block.
     * @param write Called with the updated track and extension replies after validation succeeds.
     */
    onMove({track, bubbles}: ReturnType<typeof lib.ops.move>, write: WriteTrackCallback): void {
        this.#commitTrackOperation({operation: 'move', track, bubbles}, write);
    }

    /**
     * Run hooks for a deletion and pass the validated result to the writer.
     *
     * @param proposal Result of `lib.ops.remove`, including the removed bubbles.
     * @param write Called with the updated track and extension replies after validation succeeds.
     */
    onRemove({track, bubbles}: ReturnType<typeof lib.ops.remove>, write: WriteTrackCallback): void {
        this.#commitTrackOperation({operation: 'remove', track, bubbles}, write);
    }

    /**
     * Run transfer hooks once and validate both tracks before handing either to the writer.
     *
     * @param proposal Result of `lib.ops.moveTo`, including the old-to-new ID mapping.
     * @param write Receives the updated source, destination and extension replies together.
     * @param options Pass the explicit `force` choice for this transfer, including permission to drop Git UUIDs.
     */
    onMoveTo(proposal: ReturnType<typeof lib.ops.moveTo>, write: WriteTransfer, {force = false} = {}): void {
        const {source, target, transfers} = proposal;
        const results = this.dispatch({operation: 'moveTo', source, target, transfers, force});
        const nextSource = applyExtensionData(source, results, 'sourceData', this.#extensions);
        const nextTarget = applyExtensionData(target, results, 'targetData', this.#extensions);
        write(nextSource, nextTarget, results);
    }
}
