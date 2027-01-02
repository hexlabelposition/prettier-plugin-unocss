import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { findLocalImports } from '../src/imports'

describe('findLocalImports', () => {
  let dir: string

  beforeEach(async () => {
    dir = await realpath(await mkdtemp(join(tmpdir(), 'prettier-plugin-unocss-')))
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  async function write(files: Record<string, string>): Promise<void> {
    for (const [name, text] of Object.entries(files)) {
      await mkdir(dirname(join(dir, name)), { recursive: true })
      await writeFile(join(dir, name), text)
    }
  }

  async function find(): Promise<string[]> {
    const files = await findLocalImports(join(dir, 'uno.config.ts'))
    return files.map(file => relative(dir, file)).sort()
  }

  it('finds every kind of import', async () => {
    await write({
      'uno.config.ts': [
        'import a from \'./a\'',
        'import \'./b.mjs\'',
        'export { c } from \'./c\'',
        'export * from \'./d\'',
        'const e = await import(\'./e\')',
        'const f = require(\'./f\')',
        'import g from \'./g.json\'',
        'export default {} satisfies object',
      ].join('\n'),
      'a.ts': '',
      'b.mjs': '',
      'c.mts': '',
      'd/index.ts': '',
      'e.js': '',
      'f.cjs': '',
      'g.json': '{}',
      'unused.ts': '',
    })
    expect(await find()).toEqual([
      'a.ts',
      'b.mjs',
      'c.mts',
      'd/index.ts',
      'e.js',
      'f.cjs',
      'g.json',
    ])
  })

  it('follows imports, also in a circle', async () => {
    await write({
      'uno.config.ts': 'import \'./a\'',
      'a.ts': 'import \'./b.js\'',
      'b.ts': 'import \'./a\'; import \'./uno.config\'',
    })
    expect(await find()).toEqual(['a.ts', 'b.ts'])
  })

  it('leaves out packages, types and what it can\'t resolve or parse', async () => {
    await write({
      'uno.config.ts': [
        'import \'pkg\'',
        'import \'node:fs\'',
        'import \'fs\'',
        'import \'missing\'',
        'import \'./missing\'',
        'import type { T } from \'./types\'',
        'await import(name)',
        'import \'./broken\'',
      ].join('\n'),
      'types.ts': '',
      'broken.ts': 'import {{{',
      'node_modules/pkg/index.js': '',
    })
    expect(await find()).toEqual(['broken.ts'])
  })

  it('follows workspace packages', async () => {
    await write({
      'uno.config.ts': 'import \'preset\'',
      'packages/preset/package.json': '{ "name": "preset", "main": "./src/index.ts" }',
      'packages/preset/src/index.ts': 'import \'./theme\'',
      'packages/preset/src/theme.ts': '',
    })
    await mkdir(join(dir, 'node_modules'))
    await symlink(join(dir, 'packages/preset'), join(dir, 'node_modules/preset'), 'junction')
    expect(await find()).toEqual(['packages/preset/src/index.ts', 'packages/preset/src/theme.ts'])
  })
})
