// Errors for Git identities and their mapping to local bubble IDs.
export const ErrorsGitIdentity = {
    ERROR_GIT_WORK_TREE_REQUIRED: 'git enable needs a Git working tree for this track',
    ERROR_UUID_CONFLICT: (id) => `Conflicting Git UUIDs for bubble ID ${id}`,
    ERROR_BUBBLE_ID_INVALID: (key) => `Invalid Git bubble ID "${key}"`,
    ERROR_IDENTITY_MISSING: (id) => `Missing Git identity for bubble ID ${id}`,
    ERROR_UUID_MISSING: (id) => `Missing Git UUID for bubble ID ${id}`,
    ERROR_COMMIT_HASH_INVALID: (id) => `Expected a full Git commit hash for bubble ID ${id}`,
    ERROR_BRANCH_INVALID: 'extensions.git.branch needs a track branch name, base branch and full base commit',
    ERROR_IDENTITIES_INVALID: 'extensions.git.bubbles must be an object keyed by bubble ID',
    ERROR_UUID_DUPLICATE: (id) => `Duplicate Git UUID for bubble ID ${id}`,
    ERROR_IDENTITY_UNRESOLVED: (id) => `Missing or ambiguous Git identity for bubble ID ${id}`,
    ERROR_IDENTITIES_ORPHANED: 'Git identities reference missing bubbles',
    ERROR_UNIQUE_IDS_REQUIRED: 'Git needs a unique numeric ID for each bubble',
    ERROR_TRANSFER_IDS_MISSING: 'A Git transfer needs both local IDs',
};
