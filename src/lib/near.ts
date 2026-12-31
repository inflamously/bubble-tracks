// Near-miss track names: which existing tracks a new name probably meant, so `switch flow` doesn't
// quietly create a track next to `flow-analysis`. Like git's "did you mean": a prefix, or a small edit distance.

// Comparing names.

/** Levenshtein distance: the fewest one-character inserts, deletes or substitutions from `a` to `b`. */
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

/** The name among `names` that is `name` but for case, the exact one first; undefined if none. Track names ignore case,
 *  so `Flow-Analysis` and `flow-analysis` never live side by side (they'd be one file on macOS and Windows). */
export function sameName(name: string, names: string[]): string | undefined {
  return names.includes(name) ? name : names.find((other) => other.toLowerCase() === name.toLowerCase());
}

/** Whether `name` looks like a slip for the existing `other`: the start of it, or within the cutoff. Ignores case. */
export function isNearMiss(name: string, other: string): boolean {
  const a = name.toLowerCase();
  const b = other.toLowerCase();
  return a !== b && (b.startsWith(a) || editDistance(a, b) <= nearCutoff(a));
}

/** The names among `names` that `name` probably meant, closest first. */
export function nearMisses(name: string, names: string[]): string[] {
  const a = name.toLowerCase();
  return names
    .filter((other) => isNearMiss(name, other))
    .sort((x, y) => editDistance(a, x.toLowerCase()) - editDistance(a, y.toLowerCase()) || x.localeCompare(y));
}
