import type { UnoGenerator } from '@unocss/core'
import { collapseVariantGroup, parseVariantGroup, sortRules, splitVariantGroupBody } from '@unocss/core'

/** Sorts a list of classes; the result has no whitespace at the edges. */
export type SortClasses = (input: string, uno: UnoGenerator) => Promise<string>

/**
 * Like `sortRules` from `@unocss/core`, but keeps a single space at the start
 * or end when the input has any whitespace there. Needed for template literal
 * chunks such as `px-2 ${x} mt-1`, where those spaces separate classes from
 * expressions.
 */
export async function sortPreservingEdges(
  input: string,
  uno: UnoGenerator,
  sort: SortClasses = sortRules,
): Promise<string> {
  if (!input.trim())
    return input
  const lead = /^\s/.test(input)
    ? ' '
    : ''
  const trail = /\s$/.test(input)
    ? ' '
    : ''
  return lead + (await sort(input, uno)) + trail
}

/**
 * Sorts an `@apply` list. The order is the one of `sortRules`, except that
 * utilities of the same rule keep their order instead of being sorted by name.
 *
 * `@unocss/transformer-directives` sorts the utilities by rule itself, so the
 * order in the list matters only within one rule: `@apply p-4 p-2` gives
 * `p-2`, `@apply p-2 p-4` gives `p-4`. A list whose CSS would still change is
 * returned as is.
 */
export async function sortApply(input: string, uno: UnoGenerator): Promise<string> {
  // As in `sortRules`: otherwise tokens have no variant handlers
  uno.config.details = true
  const { expanded, prefixes } = parseApply(input, uno)

  const unknown: string[] = []
  const known: [rank: number, name: string][] = []
  for (const name of expanded) {
    const utils = await uno.parseToken(name, '-')
    if (utils?.length)
      known.push([utils[0]![0] + (utils[0]![5]?.variantHandlers?.length ?? 0) * 1e5, name])
    else
      unknown.push(name)
  }
  // `toSorted` is stable
  const names = known.toSorted((a, b) => a[0] - b[0]).map(([, name]) => name).join(' ')
  const sorted = [
    ...unknown,
    prefixes.length
      ? collapseVariantGroup(names, prefixes)
      : names,
  ].join(' ').trim()

  // Compare the final text: collapsing groups moves classes too
  const before = await applyOrder(expanded, uno)
  const after = await applyOrder(parseApply(sorted, uno).expanded, uno)
  return before === after
    ? sorted
    : input
}

function parseApply(input: string, uno: UnoGenerator): { expanded: string[], prefixes: string[] } {
  const { expanded, prefixes } = parseVariantGroup(input, undefined, undefined, {
    cssVarShorthand: uno.config.cssVarShorthand,
  })
  return {
    expanded: splitVariantGroupBody(expanded).map(item => item.value).filter(Boolean),
    prefixes,
  }
}

/**
 * The CSS of an `@apply` list, in the order `@unocss/transformer-directives`
 * writes it. Utilities without variants go into the rule itself, the others
 * into new rules after it, so only the order within each of the two matters.
 */
async function applyOrder(names: string[], uno: UnoGenerator): Promise<string> {
  const utils = (await Promise.all(names.map(name => uno.parseToken(name, '-'))))
    .flatMap(utils => utils ?? [])
    .sort((a, b) => a[0] - b[0])
    .sort((a, b) => parentOrder(a[3], uno) - parentOrder(b[3], uno))

  const own: unknown[] = []
  const separate: unknown[] = []
  for (const [, selector, body, parent, meta] of utils) {
    const inRule = !parent && !meta?.noMerge && (!selector || selector === '.\\-')
    if (inRule)
      own.push(body)
    else
      separate.push([selector, body, parent])
  }
  return JSON.stringify([own, separate])
}

function parentOrder(parent: string | undefined, uno: UnoGenerator): number {
  return parent
    ? uno.getParentOrder(parent) ?? 0
    : 0
}
