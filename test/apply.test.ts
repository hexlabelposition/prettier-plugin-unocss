import type { UnoGenerator } from '@unocss/core'
import type { Options, Plugin } from 'prettier'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import MagicString from 'magic-string'
import { format } from 'prettier'
import * as astroPlugin from 'prettier-plugin-astro'
import * as sveltePlugin from 'prettier-plugin-svelte'
import { createGenerator, presetWind3, presetWind4, transformerDirectives } from 'unocss'
import { describe, expect, it } from 'vitest'
import * as plugin from '../src/index'
import { sortApply } from '../src/sort'

const configs = fileURLToPath(new URL('./configs', import.meta.url))
const at = (name: string): string => join(configs, 'wind3', name)

/** The CSS UnoCSS makes of an `@apply` list. */
async function compile(list: string, uno: UnoGenerator<any>): Promise<string> {
  const code = new MagicString(`.a { @apply ${list}; }`)
  await transformerDirectives().transform(code as any, 'a.css', { uno } as any)
  return code.toString()
}

// Many utilities of the same rule, so that order matters often
const UTILITIES = [
  'p-4',
  'p-2',
  'px-1',
  'py-3',
  'pt-5',
  'ps-1',
  'pl-2',
  'm-1',
  'mx-auto',
  'flex',
  'block',
  'bg-white',
  'bg-red-500',
  'text-sm',
  'text-red-500',
  'border',
  'border-t-2',
  'rounded-t',
  'rounded-lg',
  'shadow',
  'translate-x-1',
  'scale-50',
  'space-x-2',
  'animate-spin',
  'btn',
  'card',
  'unknown',
]
const VARIANTS = [
  '',
  '',
  '',
  'hover:',
  'focus:',
  'md:',
  'lg:',
  'dark:',
  'md:hover:',
  '!',
  'before:',
  'group-hover:',
]

/** A small seeded generator (mulberry32), so failures can be repeated. */
function random(seed: number): (max: number) => number {
  let state = seed
  return (max) => {
    state = (state + 0x6D2B79F5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) % max
  }
}

describe.each([
  ['presetWind3', presetWind3],
  ['presetWind4', presetWind4],
])('@apply with %s', (_, preset) => {
  it('never changes the CSS', async () => {
    const uno: UnoGenerator<any> = await createGenerator({
      presets: [
        preset() as any,
      ],
      shortcuts: { btn: 'px-4 py-2 rounded', card: 'p-3 hover:p-1 shadow' },
    })
    const next = random(1)
    let changed = 0
    for (let i = 0; i < 1500; i++) {
      const classes = Array.from({ length: 2 + next(6) }, () => {
        const pick = (): string => UTILITIES[next(UTILITIES.length)]!
        return next(8) === 0
          ? `hover:(${pick()} ${pick()})`
          : VARIANTS[next(VARIANTS.length)]! + pick()
      })
      const list = classes.join(' ')
      const sorted = await sortApply(list, uno)
      expect(await compile(sorted, uno), `${list} → ${sorted}`).toBe(await compile(list, uno))
      expect(await sortApply(sorted, uno), list).toBe(sorted)
      if (sorted !== list)
        changed++
    }
    // Not because everything is left alone
    expect(changed).toBeGreaterThan(700)
  })
})

describe('@apply in other files', () => {
  async function fmt(code: string, options: Options): Promise<string> {
    const once = await format(code, options)
    expect(await format(once, options)).toBe(once)
    return once
  }

  it.each([
    ['x.html', '<style>\n  .a { @apply p-4 flex; }\n</style>', []],
    [
      'x.svelte',
      '<style>\n  .a { @apply p-4 flex; }\n</style>',
      [sveltePlugin as Plugin],
    ],
    [
      'x.astro',
      '<style>\n  .a { @apply p-4 flex; }\n</style>',
      [astroPlugin as Plugin],
    ],
    ['x.ts', 'const a = css`\n  @apply p-4 flex;\n  color: $' + '{b};\n`', []],
  ] as [string, string, Plugin[]][])('sorts in %s', async (file, code, plugins) => {
    expect(await fmt(code, {
      filepath: at(file),
      plugins: [...plugins, plugin],
    })).toContain('@apply flex p-4;')
  })

  it('leaves a list with an expression alone', async () => {
    const list = '@apply p-4 $' + '{b} flex;'
    expect(await fmt(`const a = css\`\n  ${list}\n\`;\n`, {
      filepath: at('x.ts'),
      plugins: [plugin],
    })).toContain(list)
  })

  it('keeps offsets right after front matter and non-ASCII text', async () => {
    expect(await fmt('---\ntitle: x\n---\n\n/* 😀 é */\n.a { @apply p-4 flex; }\n', {
      filepath: at('x.css'),
      plugins: [plugin],
    })).toBe('---\ntitle: x\n---\n\n/* 😀 é */\n.a {\n  @apply flex p-4;\n}\n')
  })

  // Prettier prints `hover: (flex …)` here, with or without this plugin
  it.each([
    'm-1 hover:(p-4 flex) block',
    'm-1 hover: (p-4 flex) block',
  ])('leaves an unquoted variant group in a custom property as Prettier prints it: %s', async (list) => {
    const code = `.a { --at-apply: ${list}; }`
    expect(await fmt(code, {
      filepath: at('x.css'),
      plugins: [plugin],
    })).toBe(await format(code, { parser: 'css' }))
  })

  it('sorts a quoted variant group in a custom property', async () => {
    expect(await fmt('.a { --at-apply: "m-1 hover:(p-4 flex) block"; }', {
      filepath: at('x.css'),
      plugins: [plugin],
    })).toBe('.a {\n  --at-apply: "m-1 block hover:(flex p-4)";\n}\n')
  })

  it('loads the config only when there is something to sort', async () => {
    const options = {
      filepath: at('x.css'),
      plugins: [plugin],
      unoConfig: 'missing.config.ts',
    }
    expect(await fmt('.a { color: red }', options)).toBe('.a {\n  color: red;\n}\n')
    await expect(format('.a { @apply p-4 flex }', options)).rejects.toThrow('missing.config.ts')
  })
})
