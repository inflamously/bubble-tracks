// Copy plain data before freezing it so handlers cannot change the caller's objects.

/** A bubble can appear in both the track and the operation context. Freeze each object once. */
function freezeSnapshot(value: unknown): void {
  if (value === null || typeof value !== 'object' || Object.isFrozen(value)) {
    return;
  }

  Object.freeze(value);

  for (const child of Object.values(value)) {
    freezeSnapshot(child);
  }
}

/** Return a deeply frozen copy of plain data, leaving the input untouched. */
export function snapshot<T>(input: T): T {
  const copy = structuredClone(input);
  freezeSnapshot(copy);
  return copy;
}
