// node:crypto for the bundled CLI. Only Git-enabled tracks need Web Crypto.
declare const crypto: { randomUUID(): string };

/** Use the browser's Web Crypto implementation to generate a Git identity for a demo bubble. */
export function randomUUID(): string {
  return crypto.randomUUID();
}
