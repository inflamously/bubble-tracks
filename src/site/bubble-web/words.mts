/**
 * Split a demo terminal line into command words.
 *
 * @param line Full command including its name. Single or double quotes group whitespace and can enclose an empty word.
 * @returns Tokens in order with grouping quotes removed. An empty line yields an empty array.
 * @throws If a quoted word has no closing quote.
 */
export function words(line: string): string[] {
  const out: string[] = [];
  let word: string | null = null;
  let quote: string | null = null;
  for (const ch of line) {
    if (quote) {
      if (ch === quote) quote = null;
      else word += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      word ??= '';
    } else if (/\s/.test(ch)) {
      if (word !== null) out.push(word);
      word = null;
    } else word = (word ?? '') + ch;
  }
  if (quote) throw new Error('unterminated quote');
  if (word !== null) out.push(word);
  return out;
}
