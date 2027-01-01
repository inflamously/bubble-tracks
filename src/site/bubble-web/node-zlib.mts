// Match node:zlib for the UTF-8 JSON strings in transfer journals.
import * as crc from 'crc-32/crc32.js';

/** Return the unsigned CRC-32 of a UTF-8 journal string, matching Node's `zlib.crc32`. */
export function crc32(text: string): number {
  // The library returns a signed integer. Node returns the same bits unsigned.
  return crc.str(text) >>> 0;
}
