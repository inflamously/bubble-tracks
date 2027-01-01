// Valid names and result statuses for built-in extensions.
export var ExtensionStatus;
(function (ExtensionStatus) {
    ExtensionStatus["Success"] = "success";
    ExtensionStatus["Warn"] = "warn";
    ExtensionStatus["Error"] = "error";
})(ExtensionStatus || (ExtensionStatus = {}));
export const EXTENSION_NAME = /^[a-z][a-z0-9-]*$/;
//# sourceMappingURL=extensions.const.js.map