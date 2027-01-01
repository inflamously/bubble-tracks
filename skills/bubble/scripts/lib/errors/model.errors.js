// Errors for fog values, the active bubble and one-based bubble addresses.
export const ErrorsModel = {
    ERROR_FOG_TYPE_UNKNOWN: (type, types) => `unknown fog type "${type}" (use: ${types.join(', ')} — or kk, ku, uk, uu)`,
    ERROR_FOG_MARK_UNKNOWN: (word, marks) => `unknown fog mark "${word}" (use: ${marks.join(', ')})`,
    ERROR_NO_ACTIVE_BUBBLE: (hasBubbles) => hasBubbles ? 'all bubbles are done — nothing active' : 'the track is empty — nothing active',
    ERROR_BUBBLE_ADDRESS_INVALID: (addr) => `bad bubble address "${addr}"`,
    ERROR_BUBBLE_NOT_FOUND: (addr) => `no bubble at "${addr}"`,
    ERROR_BUBBLE_RANGE_SYNTAX: (spec) => `bad bubble range "${spec}" (use N or N:M)`,
    ERROR_BUBBLE_RANGE_INVALID: (spec) => `bad bubble range "${spec}"`,
};
