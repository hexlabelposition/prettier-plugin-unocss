import type { UnoGenerator } from '@unocss/core'
import type { CollectOptions } from './collect'
import type { Locator } from './index'
import { collectClassNodes } from './collect'
import { applyEdits, classNodeEdits } from './index'

/** A parser of a JavaScript expression, like Prettier's `__vue_expression` or `__ng_binding`. */
export interface ExpressionParser extends Locator {
  parse: (text: string) => Promise<unknown> | unknown
}

// An HTML entity in a bound value. Prettier formats the expression with
// entities as written, while Vue and Angular decode them: `'&amp;'` is `'&'` at runtime,
// so classes with entities would be sorted by the wrong text.
const ENTITY = /&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/i

/**
 * Sorts the classes in a bound class attribute (Vue's `:class`,
 * Angular's `[class]` and `[ngClass]`), a JavaScript expression. It is a
 * class value as a whole: strings, template literals, branches, arrays and
 * object keys (`{ 'p-4 flex': on }`).
 *
 * The expression is parsed here, the class strings are sorted in its AST and
 * their new source text replaces the old one in the value. Prettier then
 * formats the value as usual. Returns `undefined` when nothing changes or the
 * value can't be parsed (Prettier reports that itself).
 */
export async function sortBindingValue(value: string | null | undefined, uno: UnoGenerator, options: CollectOptions, parser: ExpressionParser): Promise<string | undefined> {
  if (!value)
    return undefined
  // Prettier gives the expression these two entities decoded, see its `printAttribute`
  const text = value.replaceAll('&apos;', '\'').replaceAll('&quot;', '"')
  if (ENTITY.test(text))
    return undefined

  let root: unknown
  try {
    root = await parser.parse(text)
  }
  catch {
    return undefined
  }
  const expression = (root as { node?: unknown }).node ?? root
  const nodes = collectClassNodes(expression, options, 'class-value')
  const edits = await classNodeEdits(nodes, uno, text, parser)
  return edits.length
    ? applyEdits(text, edits)
    : undefined
}
