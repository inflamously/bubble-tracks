// The in-memory demo supports UUIDs but has no Git executable or checkout.

/** Reject subprocess requests in the browser demo, which has no local Git checkout. */
export function spawnSync(): never {
  throw new Error('Git branches need a local Git checkout. The browser demo cannot run Git.');
}
