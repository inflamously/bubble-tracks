// node:crypto for the bundled CLI. Only Git-enabled tracks need Web Crypto.
declare const crypto: { randomUUID(): string };

export function randomUUID(): string {
  return crypto.randomUUID();
}
