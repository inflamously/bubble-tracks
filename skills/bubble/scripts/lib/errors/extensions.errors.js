// Errors during extension registration, validation and dispatch.
import { formatExtensionMessage } from '../extensions/message-service.js';
export const ErrorsExtensions = {
    ERROR_EXTENSION_NAME_INVALID: (name) => `Invalid extension name "${name}"`,
    ERROR_EXTENSION_DUPLICATE: (name) => `Duplicate extension "${name}"`,
    ERROR_HOOK_INVALID: (name, key) => `Extension "${name}" needs a function for ${key}`,
    ERROR_HOOK_MISSING: (name) => `Extension "${name}" needs at least one operation hook`,
    ERROR_MOVE_TO_DATA_INVALID: (name) => `Extension "${name}" must use sourceData or targetData for moveTo`,
    ERROR_TRANSFER_DATA_UNEXPECTED: (name) => `Extension "${name}" can only use sourceData or targetData for moveTo`,
    ERROR_EXTENSION_DATA_INVALID: (name) => `Invalid data for extension "${name}" — expected a named JSON object`,
    ERROR_RESULT_STATUS_INVALID: (name) => `Invalid result from extension "${name}" — expected success, warn or error`,
    ERROR_RESULT_REASON_MISSING: (name) => `Invalid result from extension "${name}" — missing reason`,
    ERROR_RESULT_PROPOSAL_INVALID: (name) => `Invalid result from extension "${name}" — propose must be nonempty text`,
    ERROR_NAMESPACES_INVALID: 'Invalid track extensions — expected an object',
    ERROR_EXTENSION_REJECTED: formatExtensionMessage,
};
