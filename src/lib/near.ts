// Near-miss track names: which existing tracks a new name probably meant, so `switch flow` doesn't
// quietly create a track next to `flow-analysis`. Like git's "did you mean": a prefix, or a small edit distance.

// Comparing names.

/**
 * Compute case-sensitive Levenshtein distance.
 *
 * @param a Starting text.
 * @param b Target text.
 * @returns The fewest single-character insertions, deletions and substitutions needed to transform `a` into `b`.
 */
export function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length }, (_, j) => j + 1);
  let distance = b.length;
  for (let i = 0; i < a.length; i++) {
    // Keep the left and diagonal cells as we overwrite the previous row.
    let diagonal = i;
    distance = i + 1;
    for (const [j, above] of row.entries()) {
      distance = Math.min(above + 1, distance + 1, diagonal + (a[i] === b[j] ? 0 : 1));
      diagonal = above;
      row[j] = distance;
    }
  }
  return distance;
}

/** How many edits still count as a slip: none up to 3 characters (`ui` vs `ux`), 1 at 4, 2 from 5 on. */
export const nearCutoff = (name: string) => Math.min(2, Math.max(0, name.length - 3));

/**
 * Resolve a requested track name while preserving its on-disk spelling.
 *
 * @param name Name supplied to the CLI.
 * @param names Existing track names to search.
 * @returns The exact match first, otherwise the first case-insensitive match or `undefined`.
 */
export function sameName(name: string, names: string[]): string | undefined {
  return names.includes(name) ? name : names.find((other) => other.toLowerCase() === name.toLowerCase());
}

/**
 * Check a possible typo or abbreviation, ignoring case.
 *
 * @param name Requested name. Its length determines the edit-distance cutoff.
 * @param other Existing track name against which to check the prefix and distance.
 * @returns True for a distinct name that starts with the request or falls within the cutoff.
 */
export function isNearMiss(name: string, other: string): boolean {
  const a = name.toLowerCase();
  const b = other.toLowerCase();
  return a !== b && (b.startsWith(a) || editDistance(a, b) <= nearCutoff(a));
}

/**
 * Rank possible matches for a proposed track name.
 *
 * @param name Requested spelling or prefix.
 * @param names Candidate names, typically the open tracks.
 * @returns A new list of near matches sorted by distance, then by name. Exact matches are excluded.
 */
export function nearMisses(name: string, names: string[]): string[] {
  const a = name.toLowerCase();
  return names
    .filter((other) => isNearMiss(name, other))
    .sort((x, y) => editDistance(a, x.toLowerCase()) - editDistance(a, y.toLowerCase()) || x.localeCompare(y));
}
