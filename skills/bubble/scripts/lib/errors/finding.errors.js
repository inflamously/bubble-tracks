// Errors when adding or dropping research findings.
export const ErrorsFinding = {
    ERROR_FINDING_TEXT_MISSING: 'finding needs text (or M - to drop finding M, - to drop all)',
    ERROR_FINDING_NOT_FOUND: (position, title) => `no finding ${position} on "${title}"`,
};
