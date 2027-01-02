import type { ParserOptions } from 'prettier'
import { statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, extname, resolve } from 'node:path'
import { parsers as babelParsers } from 'prettier/plugins/babel'
import { isNode, walk } from './transform/walk'

// What the config loader (`jiti`) tries, in its order
const EXTENSIONS = [
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.json',
]
const SCRIPT = /\.[cm]?[jt]sx?$/
const NODE_MODULES = /[\\/]node_modules[\\/]/

/**
 * Finds the local files a module imports, directly or through other local
 * files, without running them. Packages in `node_modules` are left out, but
 * not workspace packages, which are linked from there.
 *
 * Best effort: a file that can't be read or parsed and an import that can't be
 * resolved are skipped. Loading the config reports real mistakes.
 */
export async function findLocalImports(entry: string): Promise<string[]> {
  const found = new Set([entry])
  // Files added during the loop are visited too
  for (const file of found) {
    if (!SCRIPT.test(file))
      continue
    for (const specifier of await importsOf(file)) {
      const imported = resolveImport(specifier, file)
      if (imported && !NODE_MODULES.test(imported))
        found.add(imported)
    }
  }
  found.delete(entry)
  return [...found]
}

/** The module names a file imports, if they are plain strings. */
async function importsOf(file: string): Promise<Set<string>> {
  const specifiers = new Set<string>()
  let ast: unknown
  try {
    const text = await readFile(file, 'utf8')
    ast = await babelParsers['babel-ts'].parse(text, { filepath: file } as ParserOptions)
  }
  catch {
    return specifiers
  }

  const add = (source: unknown): void => {
    if (isNode(source) && typeof source.value === 'string')
      specifiers.add(source.value)
  }
  walk(ast, (node) => {
    switch (node.type) {
      // import a from './a', export * from './a'
      case 'ImportDeclaration':
      case 'ExportNamedDeclaration':
      case 'ExportAllDeclaration':
        // Types don't exist at runtime
        if (node.importKind !== 'type' && node.exportKind !== 'type')
          add(node.source)
        break
      // import('./a')
      case 'ImportExpression':
        add(node.source)
        break
      // require('./a'), and import('./a') in Babel's older AST
      case 'CallExpression':
        if (isNode(node.callee) && (node.callee.type === 'Import' || node.callee.name === 'require'))
          add((node.arguments as unknown[])[0])
        break
    }
  })
  return specifiers
}

function resolveImport(specifier: string, from: string): string | undefined {
  if (/^\.{0,2}\//.test(specifier) || specifier === '.' || specifier === '..')
    return resolveFile(resolve(dirname(from), specifier))
  try {
    const path = createRequire(from).resolve(specifier)
    // Node's own modules resolve to their name
    return isFile(path)
      ? path
      : undefined
  }
  catch {
    return undefined
  }
}

function resolveFile(path: string): string | undefined {
  // `./a.js` may mean `./a.ts`
  const extension = extname(path)
  const source = /^\.[cm]?js$/.test(extension)
    ? path.slice(0, -extension.length) + extension.replace('j', 't')
    : undefined
  return [
    path,
    ...EXTENSIONS.map(extension => path + extension),
    ...source
      ? [source]
      : [],
    ...EXTENSIONS.map(extension => resolve(path, `index${extension}`)),
  ].find(isFile)
}

function isFile(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isFile() ?? false
}
