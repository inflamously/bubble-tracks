// Errors when marking the source of a fork.
export const ErrorsMark = {
    ERROR_FORK_DONE: (title) => `"${title}" is done — nothing left to fork`,
    ERROR_ALREADY_FORKED: (title, fork) => `"${title}" is already forked to ${fork}`,
};
