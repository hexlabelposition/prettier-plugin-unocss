# prettier-plugin-unocss

[![npm version][npm-version-src]][npm-version-href]
[![npm downloads][npm-downloads-src]][npm-downloads-href]
[![CI][ci-src]][ci-href]
[![License][license-src]][license-href]

A [Prettier](https://prettier.io) plugin that sorts [UnoCSS](https://unocss.dev) utilities, using **your own `uno.config`**. Custom rules, shortcuts and presets are sorted correctly, in the same order as the UnoCSS ESLint rule.

```diff
- <div className="shadow md:p-8 p-4 my-custom rounded-lg bg-white flex">
+ <div className="my-custom flex rounded-lg bg-white p-4 shadow md:p-8">
```

Think [`prettier-plugin-tailwindcss`](https://github.com/tailwindlabs/prettier-plugin-tailwindcss), but for UnoCSS.

> [!NOTE]
> **Unofficial, with the official order.** This is a community plugin, not made or endorsed by the UnoCSS team. The order itself comes from UnoCSS: classes are sorted by `sortRules` from `@unocss/core`, the same function the UnoCSS ESLint rule uses.

| Section                                                                 | What's inside                                                |
| ----------------------------------------------------------------------- | ------------------------------------------------------------ |
| [Why](#why)                                                             | What the plugin is for                                       |
| [Installation](#installation)                                           | Install and enable it                                        |
| [What gets sorted](#what-gets-sorted)                                   | Languages, attributes and functions                          |
| [How classes are ordered](#how-classes-are-ordered)                     | The order, duplicates, line breaks                           |
| [Using with other Prettier plugins](#using-with-other-prettier-plugins) | Plugin order, Svelte, Astro, import sorters                  |
| [Options](#options)                                                     | `unoConfig`, `unoAttributes`, `unoFunctions`, `unoVariables` |
| [Limitations](#limitations)                                             | What isn't sorted or needs care                              |
| [Performance](#performance)                                             | Cost of the first and every next file                        |
| [Development](#development)                                             | Scripts and tests                                            |
| [Credits](#credits)                                                     | Where the code comes from                                    |
| [License](#license)                                                     | MIT                                                          |

## Why

UnoCSS already sorts classes with the ESLint rule [`@unocss/order`](https://unocss.dev/integrations/eslint). This plugin brings the same order to Prettier, for projects that format with Prettier and want classes sorted on save, without running ESLint for it.

## Installation

Requires Node.js 22.18 or later and Prettier 3.

```bash
pnpm add -D prettier prettier-plugin-unocss
# or
npm install -D prettier prettier-plugin-unocss
```

```js
// prettier.config.js

/**
 * @see https://prettier.io/docs/configuration
 * @type {import("prettier").Config}
 */
const config = {
  plugins: ['prettier-plugin-unocss'],
}

export default config
```

That's it. The plugin finds `uno.config.*` (or `unocss.config.*`) next to each file or in a parent directory, so monorepos with several configs work. A file without a config is left untouched. If the config fails to load, Prettier reports the error with the config path, instead of silently not sorting.

In an editor, a TypeScript config is loaded again when it, a file it imports or one of its `configDeps` changes, so there is no need to restart Prettier (for JavaScript configs, see [Limitations](#limitations)).

## What gets sorted

| Where               | What                                                                                                                         |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| JS / TS / JSX / TSX | `class` and `className`, `clsx` / `cn` / `cx` / `classnames` / `tv` / `cva` calls, class variables (`const clsButton = '…'`) |
| Vue                 | `class`, `:class` (strings, arrays, objects), attributify (`<div p-4 flex>`)                                                 |
| HTML                | `class`                                                                                                                      |
| Angular             | `class`, `[class]`, `ngClass`, `[ngClass]`, in `*.component.html` and in `@Component({ template })`                          |
| Svelte              | `class="…"`, `class={…}`; `class:name` directives are left alone                                                             |
| Astro               | `class`, `class:list`                                                                                                        |
| CSS / SCSS / Less   | `@apply`, `--at-apply` (and `--uno-apply`, `--uno`)                                                                          |

`<script>` blocks and the Astro frontmatter are sorted like any JS/TS file, `<style>` blocks like any CSS file.

Inside class functions and attributes, the plugin also follows conditionals (`on ? 'a b' : 'c'`), `&&` / `||` / `??`, arrays, object values, template literals, and tagged templates whose tag is in `unoFunctions` (add `tw` there for ``tw`…` ``). Object **keys** are classes in `clsx`-like functions (`clsx({ 'p-4 flex': on })`), but never in `tv` / `cva`, where they are names.

Attributify utilities are sorted only when `presetAttributify` is in your config.

## How classes are ordered

1. Classes UnoCSS doesn't know come first, in their original order.
2. Then utilities, in the order of the rules that match them in your config.
3. Utilities with variants (`hover:`, `md:`) come after the ones without; more variants, further back.
4. Variant groups `hover:(a b)` are sorted inside and stay grouped.

Icons from `presetIcons` count as unknown classes and go first, as with the ESLint rule: icon collections are not loaded for sorting.

Like `eslint --fix` with the UnoCSS rule, the plugin keeps duplicate classes (`p-4 flex p-4` → `flex p-4 p-4`) and puts a class list split over several lines on one line.

In `@apply` and `--at-apply`, utilities of the same rule keep their order (`@apply p-4 p-2` stays), because there the last one wins.

Formatting never changes what your code does: when a string is ambiguous (unusual escapes, a class glued to `${…}`), it is left alone.

## Using with other Prettier plugins

Put `prettier-plugin-unocss` **last** in `plugins`:

```json
{
  "plugins": [
    "prettier-plugin-svelte",
    "prettier-plugin-astro",
    "@ianvs/prettier-plugin-sort-imports",
    "prettier-plugin-unocss"
  ]
}
```

Prettier lets only one plugin own a parser, the last one. This plugin builds on the parser of the plugins before it, so their changes are kept and classes are sorted on top. Tested with:

| Plugin                                  | Notes                      |
| --------------------------------------- | -------------------------- |
| `prettier-plugin-svelte`                | Needed for `.svelte` (v4+) |
| `prettier-plugin-astro`                 | Needed for `.astro` (v1+)  |
| `prettier-plugin-organize-imports`      | JS, TS, Vue                |
| `@ianvs/prettier-plugin-sort-imports`   | JS, TS, Vue                |
| `@trivago/prettier-plugin-sort-imports` | JS, TS, Vue, Svelte        |

Don't use it together with `prettier-plugin-tailwindcss`: both sort classes, by different orders.

## Options

| Option          | Default                                           | Description                                               |
| --------------- | ------------------------------------------------- | --------------------------------------------------------- |
| `unoConfig`     | found automatically                               | Path to the UnoCSS config file, relative to the cwd       |
| `unoAttributes` | `["class", "className"]`                          | Attributes whose value is sorted                          |
| `unoFunctions`  | `["clsx", "cn", "cx", "classnames", "tv", "cva"]` | Functions and template tags whose arguments are sorted    |
| `unoVariables`  | `["^cls", "classNames?$"]`                        | Regular expressions (case-insensitive) for variable names |

A list you set replaces the default, so repeat the defaults you want to keep:

```ts
// prettier.config.ts
import type { Config } from 'prettier'
import type { PluginOptions } from 'prettier-plugin-unocss'

const config: Config & PluginOptions = {
  plugins: ['prettier-plugin-unocss'],
  unoFunctions: ['clsx', 'cn', 'tw'],
}

export default config
```

## Limitations

- **JavaScript configs.** Node.js caches JavaScript and JSON modules, so changes in `uno.config.js` / `.mjs` / `.cjs`, and in `.js` or `.json` files a config imports, are picked up only when Prettier restarts. TypeScript files don't have this problem.
- **Files the config only reads** (`readFileSync`, a computed `import(name)`) aren't found automatically: list them in `configDeps`.
- **Attributify** is sorted only in Vue templates, and only valueless attributes (`<div p-4 flex>`, not `text="sm white"`).
- **Angular:** a `class` with an interpolation (`class="p-4 {{ size }}"`) is left as it is. Templates not named `*.component.html` need `"parser": "angular"` in Prettier's `overrides`.
- **CSS:** a list with a comment, an escape, `@apply … !important`, or SCSS / Less variables and interpolation is left as it is. Prettier itself breaks variant groups in unquoted custom properties (`--at-apply: hover:(p-4 flex)` becomes `hover: (p-4 flex)`): put the list in quotes, or use `@apply`.
- **Plugin order.** This plugin must be last in `plugins`, see above. Plugins that replace other parsers than the tested ones may work, but are not tested.
- **Svelte:** in editors, the cursor may move a little within a line whose classes were sorted.

## Performance

The config is loaded once per Prettier process, so the first file pays for it; every next file pays only for sorting. In an editor Prettier keeps running, so a save costs only the per-file time, and the config is loaded again only when it changes.

`pnpm bench`: 200 generated TSX files with about 50 class strings each, median of 5 runs, Intel Core i5-11400H, Node 26, `presetWind3`:

|                   | First file | Each next file |
| ----------------- | ---------: | -------------: |
| Prettier          |      99 ms |         6.3 ms |
| Prettier + plugin |     482 ms |        10.9 ms |
| Plugin overhead   |     383 ms |         4.6 ms |

`presetWind4`, `presetMini` and `presetIcons` give about the same numbers. Icon collections are not loaded for sorting.

## Development

```bash
pnpm install
pnpm test        # Vitest
pnpm play        # format playground/example.tsx with the local build
pnpm bench       # benchmark, see Performance
pnpm lint
pnpm typecheck
```

Tests check that every fixture gives the same result as `eslint --fix` with the UnoCSS rules, apart from documented differences. To compare on a real project: `CORPUS=path/to/project pnpm vitest run test/eslint-corpus.test.ts`.

Releases: `pnpm release` asks for the new version, then commits, tags (both signed) and pushes it; for the tag, CI runs the checks, stages the package on npm with provenance (trusted publishing, no token) and creates the GitHub release with notes from the commit messages. The staged version is installable once a maintainer approves it with 2FA on npmjs.com or with `npm stage approve`. Changes: [GitHub Releases](https://github.com/hexlabelposition/prettier-plugin-unocss/releases).

How it works: [`ARCHITECTURE.md`](./ARCHITECTURE.md). Rules for coding agents: [`AGENTS.md`](./AGENTS.md).

## Credits

Classes are sorted by `sortRules` from [`@unocss/core`](https://github.com/unocss/unocss), the function behind the UnoCSS ESLint plugin. The parser wrapping follows `prettier-plugin-tailwindcss`.

This is an independent community project, not affiliated with or endorsed by the UnoCSS team.

## License

[MIT](./LICENSE)

<!-- Badges -->

[npm-version-src]: https://img.shields.io/npm/v/prettier-plugin-unocss?style=flat&labelColor=555&color=1fa669
[npm-version-href]: https://npmjs.com/package/prettier-plugin-unocss
[npm-downloads-src]: https://img.shields.io/npm/dm/prettier-plugin-unocss?style=flat&labelColor=555&color=1fa669
[npm-downloads-href]: https://npmjs.com/package/prettier-plugin-unocss
[ci-src]: https://img.shields.io/github/actions/workflow/status/hexlabelposition/prettier-plugin-unocss/ci.yml?branch=main&style=flat&labelColor=555&label=CI
[ci-href]: https://github.com/hexlabelposition/prettier-plugin-unocss/actions/workflows/ci.yml
[license-src]: https://img.shields.io/github/license/hexlabelposition/prettier-plugin-unocss.svg?style=flat&labelColor=555&color=1fa669
[license-href]: https://github.com/hexlabelposition/prettier-plugin-unocss/blob/main/LICENSE
