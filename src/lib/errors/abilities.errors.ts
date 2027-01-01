// Errors when loading an ability or selecting its context.

export const ErrorsAbilities = {
  ERROR_ABILITY_FRONTMATTER_MISSING: 'missing --- frontmatter (name, description, type)',
  ERROR_ABILITY_NAME_INVALID: (name: string) => `bad ability name "${name}" (letters, digits, - and _ only)`,
  ERROR_ABILITY_TYPE_INVALID: (type: string | undefined, types: readonly string[]) =>
    `type must be ${types.join(' or ')}, got "${type || ''}"`,
  ERROR_ABILITY_BODY_MISSING: 'empty body — write the workflow below the frontmatter',
  ERROR_ABILITY_NOT_FOUND: (name: string, known: readonly string[], where: string) =>
    `no ability "${name}" (${known.length ? `abilities: ${known.join(', ')}` : `none yet — add <name>.md to ${where}`})`,
  ERROR_ABILITY_BROKEN: (name: string, file: string, problem: string | undefined) =>
    `ability "${name}" is broken (${file}): ${problem}`,
  ERROR_ABILITY_REQUIRES_BUBBLE: (name: string, closed: boolean) =>
    `track "${name}" has no active bubble${closed ? ' (closed)' : ''} — a bubble ability needs one`,
  ERROR_ABILITY_USAGE: 'usage: bubble:<ability> [text]',
} as const;
