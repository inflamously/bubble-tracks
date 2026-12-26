// Check the shape of the Git index and its correspondence to live IDs.
/** Require a positive integer written exactly as its local ID, so "01" cannot alias "1". */
function assertBubbleId(key) {
    const id = Number(key);
    if (!Number.isSafeInteger(id) || id < 1 || String(id) !== key) {
        throw new Error(`Invalid Git bubble ID "${key}"`);
    }
}
/** Require an identity with a nonempty UUID before checking it against other bubbles. */
function assertGitIdentity(identity, id) {
    if (!identity || typeof identity !== 'object' || !('uuid' in identity)) {
        throw new Error(`Missing Git identity for bubble ID ${id}`);
    }
    if (typeof identity.uuid !== 'string' || !identity.uuid.trim()) {
        throw new Error(`Missing Git UUID for bubble ID ${id}`);
    }
}
/** Check the Git index and its entries before reading identities by ID. */
export function checkGitData(data) {
    const identities = data.bubbles;
    if (!identities || typeof identities !== 'object' || Array.isArray(identities)) {
        throw new Error('extensions.git.bubbles must be an object keyed by bubble ID');
    }
    const seenUuids = new Set();
    for (const [id, identity] of Object.entries(identities)) {
        assertBubbleId(id);
        assertGitIdentity(identity, id);
        if (seenUuids.has(identity.uuid)) {
            throw new Error(`Duplicate Git UUID for bubble ID ${id}`);
        }
        seenUuids.add(identity.uuid);
    }
}
/** Require exactly one Git identity per current bubble and reject leftover entries. */
export function validateGitData(data, ids) {
    checkGitData(data);
    const remaining = new Set(Object.keys(data.bubbles));
    for (const id of ids) {
        if (id === undefined || !remaining.delete(String(id))) {
            throw new Error(`Missing or ambiguous Git identity for bubble ID ${id}`);
        }
    }
    if (remaining.size > 0) {
        throw new Error('Git identities reference missing bubbles');
    }
}
