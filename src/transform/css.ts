import type { UnoGenerator } from '@unocss/core'
import type { TextEdit } from './index'
import { sortApply } from '../sort'
import { plainUnits, sortUnits } from './escapes'

/** A node of Prettier's PostCSS AST (`css`, `scss`, `less` parsers). */
interface CssNode {
  type: string
  /** An at-rule's name. */
  name?: string
  /** A declaration's property. */
  prop?: string
  nodes?: CssNode[]
  source?: { start?: { offset?: number } }
  /** Source text that PostCSS keeps for printing. */
  raws?: {
    afterName?: string
    params?: unknown
    between?: string
    value?: unknown
  }
}

// The default `applyVariable` of `@unocss/transformer-directives`
const APPLY_VARIABLES = new Set(['--at-apply', '--uno-apply', '--uno'])

const APPLY = /@apply|--at-apply|--uno/

/** Whether a stylesheet may have class lists; if not, no config is needed. */
export function hasApply(text: string): boolean {
  return APPLY.test(text)
}

// Not a plain class list:
// - escapes, SCSS / Less interpolation and variables, several declarations
// - comments
// - placeholders of `${…}` in CSS-in-JS, which Prettier formats as SCSS
const NOT_PLAIN = /[\\{};$]|\/\*|\/\/|@prettier-placeholder/
// - `!important`, which belongs to the whole list
// - a Less variable (`@classes`)
// - a comma-separated list
const NOT_CLASS = /^!$|^!?important$|^@[\w-]+$|,$/

// A variant group, `hover:(p-4 flex)`. Prettier prints it as `hover: (p-4 flex)`
// in an unquoted custom property, which is no longer a group
const GROUP = /(?:^|[\s:-])\(/

// Characters a regrouped variant group must not bring in
const CSS_UNSAFE = /['"\\{};]/

/**
 * Sorts the classes in `@apply` and `--at-apply` lists, and returns the
 * changes as edits of `text`: Prettier parses declaration values further, so
 * the caller parses the sorted text again instead of changing the AST.
 */
export async function cssClassEdits(ast: unknown, text: string, uno: UnoGenerator): Promise<TextEdit[]> {
  const edits: TextEdit[] = []
  for (const list of collectLists(ast as CssNode, text)) {
    const sorted = await sortList(list.raw, uno)
    if (sorted !== undefined)
      edits.push({ ...list, raw: sorted })
  }
  return edits
}

function collectLists(root: CssNode, text: string): TextEdit[] {
  const lists: TextEdit[] = []
  const visit = (node: CssNode): void => {
    const list = listOf(node)
    // The text must be where we think it is
    if (list && text.startsWith(list.raw, list.start))
      lists.push(list)
    node.nodes?.forEach(visit)
  }
  visit(root)
  return lists
}

function listOf({ type, name, prop, source, raws }: CssNode): TextEdit | undefined {
  const offset = source?.start?.offset
  if (offset === undefined)
    return undefined

  let start: number
  let raw: unknown
  if (type === 'css-atrule' && name === 'apply') {
    start = offset + '@apply'.length + (raws?.afterName ?? '').length
    raw = raws?.params
  }
  else if (type === 'css-decl' && prop && APPLY_VARIABLES.has(prop)) {
    start = offset + prop.length + (raws?.between ?? '').length
    raw = raws?.value
    if (typeof raw === 'string' && !/^['"]/.test(raw) && GROUP.test(raw))
      return undefined
  }
  else {
    return undefined
  }
  return typeof raw === 'string'
    ? { start, end: start + raw.length, raw }
    : undefined
}

/** Returns `undefined` to leave the list alone. */
async function sortList(raw: string, uno: UnoGenerator): Promise<string | undefined> {
  // UnoCSS allows quotes around the whole list: `--at-apply: "p-4 flex"`
  const quoted = /^(['"])(.*)\1$/s.exec(raw)
  const quote = quoted?.[1] ?? ''
  const list = quoted?.[2] ?? raw
  if ((quote && list.includes(quote)) || NOT_PLAIN.test(list))
    return undefined

  const words = list.trim().split(/\s+/)
  // A quoted string with a space, `content-['a b']`, must stay in one piece
  if (words.some(word => NOT_CLASS.test(word) || hasOpenQuote(word)))
    return undefined

  const sorted = await sortUnits(plainUnits(list), uno, CSS_UNSAFE, true, sortApply)
  return sorted && quote + sorted.raw + quote
}

function hasOpenQuote(word: string): boolean {
  return word.split('"').length % 2 === 0 || word.split('\'').length % 2 === 0
}
