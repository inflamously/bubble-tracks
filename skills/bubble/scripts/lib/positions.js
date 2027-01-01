// Position syntax shared by the CLI and track operations. Callers check bounds.
export const BUBBLE_ADDRESS_REGEX = /^\d+$/;
export const BUBBLE_RANGE_REGEX = /^(?<from>\d+)(?::(?<to>\d+))?$/;
/** Both hints and findings use a single space before the dash to drop one entry. */
export const DROP_POSITION_REGEX = /^(?<position>\d+) -$/;
//# sourceMappingURL=positions.js.map