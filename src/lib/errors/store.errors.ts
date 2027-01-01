// Errors when finding, reading, saving or migrating a track.

export const ErrorsStore = {
  ERROR_TRACK_NAME_INVALID: (name: string | undefined) => `bad track name "${name || ''}" (letters, digits, - and _ only)`,
  ERROR_BUBBLES_MISSING: 'missing "bubbles" array',
  ERROR_TRACK_CHANGED: (name: string) =>
    `track "${name}" changed since it was read — run show and check bubble numbers before retrying`,
  ERROR_TRACK_DIRECTORY_MISSING: (dir: string) => `no bubble track found from ${dir} — start one with: switch <name>`,
  ERROR_CURRENT_TRACK_MISSING: (name: string, names: readonly string[]) =>
    `current track "${name}" not found — use: switch <name> (tracks: ${names.join(', ')})`,
  ERROR_TRACK_INVALID: (file: string, reason: string | undefined) => `invalid ${file}: ${reason}`,
  ERROR_TARGET_TRACK_MISSING: (name: string) => `no track "${name}" — create it first: create ${name}`,
  ERROR_TRACK_CLOSED: (name: string) =>
    `track "${name}" is closed (read-only) — fork, diverge or switch to keep working`,
  ERROR_BUBBLE_INVALID: 'invalid bubble',
  ERROR_BUBBLE_ID_INVALID: (id: number) => `invalid or duplicate bubble ID ${id}`,
  ERROR_NEXT_ID_INVALID: 'invalid nextId',
  ERROR_BUBBLE_IDS_EXHAUSTED: 'no safe bubble IDs left',
  ERROR_MIGRATION_FAILED: (file: string, reason: string) => `cannot migrate ${file} — ${reason}`,
  ERROR_CURRENT_TRACK_CHANGED: 'The current track changed — run show before retrying',
} as const;
