import { realpathSync } from 'node:fs'
import nodeModule, { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

// Node's cache of CommonJS and JSON modules, shared by the whole process
const requireCache = createRequire(import.meta.url).cache

/** Files of configs loaded before, so Node may have them in its caches. */
const seen = new Set<string>()
let version = 0

/**
 * Runs `load`, which imports `files`, so that it gets their current content.
 *
 * `jiti`, the config loader, reads TypeScript files itself, but imports
 * JavaScript and JSON with Node, which keeps modules as long as the process
 * runs. CommonJS modules can be removed from its cache. ES modules can't: they
 * get another URL (`uno.config.js?unocss=1`) from a resolve hook instead.
 *
 * The hook is there only during the load, only when a file was loaded before,
 * and changes only `files`, so it doesn't affect other code in the process.
 */
export async function loadFresh<T>(files: Iterable<string>, load: () => Promise<T>): Promise<T> {
  // Node uses real paths
  const paths = new Set(Array.from(files, realPath))
  const reload = [...paths].some(path => seen.has(path))
  for (const path of paths)
    seen.add(path)
  // `registerHooks`: not in other runtimes
  if (!reload || !nodeModule.registerHooks)
    return load()

  for (const path of paths)
    delete requireCache[path]
  const query = `?unocss=${++version}`
  const hooks = nodeModule.registerHooks({
    resolve(specifier, context, nextResolve) {
      const result = nextResolve(specifier, context)
      return result.url.startsWith('file:') && !result.url.includes('?') && paths.has(fileURLToPath(result.url))
        ? { ...result, url: result.url + query }
        : result
    },
  })
  try {
    return await load()
  }
  finally {
    hooks.deregister()
  }
}

function realPath(path: string): string {
  try {
    return realpathSync(path)
  }
  catch {
    // A missing file from `configDeps`
    return path
  }
}
