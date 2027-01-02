import type { UnoGenerator } from '@unocss/core'
import type { ExpressionParser } from './binding'
import type { CollectOptions } from './collect'
import type { HtmlNode } from './html'
import { sortBindingValue } from './binding'
import { sortStaticAttributes, walkElements } from './html'

export interface AngularOptions extends CollectOptions {
  /** The parser for bound values: Prettier's `__ng_binding`. */
  expressionParser: ExpressionParser
}

// `[class]`, `[attr.class]`, `bind-class`; not `[class.p-4]`, whose name is one class
const BINDING = /^(?:\[(?:attr\.)?([^\].]+)\]|bind-(.+))$/

/**
 * Sorts the classes in an Angular template, in place: static `class="…"` and
 * bound `[class]="…"` (for every name in `attributes`), and the `ngClass`
 * directive, static or bound, along with `class`.
 */
export async function sortClassesInAngularAst(ast: unknown, uno: UnoGenerator, options: AngularOptions): Promise<void> {
  const attributes = new Set(options.attributes)
  if (attributes.has('class'))
    attributes.add('ngClass')

  const statics: HtmlNode[] = []
  const bindings: HtmlNode[] = []
  walkElements(ast as HtmlNode, (element) => {
    for (const attr of element.attrs ?? []) {
      const name = attr.name ?? ''
      const binding = BINDING.exec(name)
      if (attributes.has(name))
        statics.push(attr)
      else if (binding && attributes.has(binding[1] ?? binding[2]!))
        bindings.push(attr)
    }
  })

  await sortStaticAttributes(statics, uno)
  for (const attr of bindings) {
    const sorted = await sortBindingValue(attr.value, uno, options, options.expressionParser)
    if (sorted !== undefined)
      attr.value = sorted
  }
}
