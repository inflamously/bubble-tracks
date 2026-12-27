// Register built-in extensions and dispatch each operation against one shared snapshot.
import { EXTENSION_NAME } from './extensions.const.js';
import { snapshot } from './snapshot.js';
import { applyExtensionData } from './update.js';
import { checkExtensionResult } from './validate.js';
/** Keep a local copy of each extension's functions in registration order. */
export class ExtensionRegistry {
    #extensions = [];
    /** Register handlers in order and reject duplicate names. */
    constructor(extensions) {
        for (const { name, main, validate } of extensions) {
            if (typeof name !== 'string' || !EXTENSION_NAME.test(name)) {
                throw new Error(`Invalid extension name "${name}"`);
            }
            if (this.#extensions.some(extension => extension.name === name)) {
                throw new Error(`Duplicate extension "${name}"`);
            }
            if (typeof main !== 'function') {
                throw new Error(`Extension "${name}" needs a main function`);
            }
            this.#extensions.push({ name, main, validate });
        }
    }
    /** Capture the response before the next handler runs. The registry supplies the name. */
    static #handleExtensionResult(name, result, operation) {
        checkExtensionResult(name, result);
        const { status, reason, data, sourceData, targetData } = result;
        if (operation === 'moveTo') {
            if (data !== undefined) {
                throw new Error(`Extension "${name}" must use sourceData or targetData for moveTo`);
            }
            return {
                status,
                reason,
                ...(sourceData !== undefined && { sourceData: structuredClone(sourceData) }),
                ...(targetData !== undefined && { targetData: structuredClone(targetData) }),
            };
        }
        if (sourceData !== undefined || targetData !== undefined) {
            throw new Error(`Extension "${name}" can only use sourceData or targetData for moveTo`);
        }
        if (data !== undefined) {
            return { status, reason, data: structuredClone(data) };
        }
        return { status, reason };
    }
    /** Run every handler on the same frozen snapshot and collect replies by name. */
    dispatch(context) {
        const results = new Map();
        if (this.#extensions.length === 0) {
            return results;
        }
        const contextSnapshot = snapshot(context);
        for (const { name, main } of this.#extensions) {
            const result = main(contextSnapshot);
            results.set(name, ExtensionRegistry.#handleExtensionResult(name, result, context.operation));
        }
        return results;
    }
    /** Only the caller's writer can persist the validated track. */
    #commitTrackOperation(context, write) {
        const results = this.dispatch(context);
        const track = applyExtensionData(context.track, results, 'data', this.#extensions);
        write(track);
    }
    /** Both add and insert produce a new bubble. */
    onAdd({ track, bubble }, write) {
        this.#commitTrackOperation({ operation: 'add', track, bubble }, write);
    }
    onMove({ track, bubbles }, write) {
        this.#commitTrackOperation({ operation: 'move', track, bubbles }, write);
    }
    onRemove({ track, bubbles }, write) {
        this.#commitTrackOperation({ operation: 'remove', track, bubbles }, write);
    }
    /** Both tracks must pass validation before the writer sees either one. */
    onMoveTo(proposal, write) {
        const { source, target, transfers } = proposal;
        const results = this.dispatch({ operation: 'moveTo', source, target, transfers });
        const nextSource = applyExtensionData(source, results, 'sourceData', this.#extensions);
        const nextTarget = applyExtensionData(target, results, 'targetData', this.#extensions);
        write(nextSource, nextTarget);
    }
}
