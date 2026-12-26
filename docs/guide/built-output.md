---
description: 'Check framework build output with edgefit: Nuxt, Nitro, SvelteKit, Astro, Vercel Build Output and Netlify output, with sourcemaps to your source.'
---

# Framework build output

Frameworks such as Nuxt, Nitro, SvelteKit and Astro import virtual modules like `#imports` that only the framework's own build can resolve. edgefit cannot follow those from your source, so for framework apps you build first and scan the output.

```sh
npx nuxi build --preset cloudflare_module
npx edgefit check --built .output/server
```

For a project that builds with Vite and the Cloudflare Vite plugin or Nitro 3, see [Check after `vite build`](/guide/vite).

`--built` takes the output directory or its entry file:

```sh
npx edgefit check --built .output/server            # the directory
npx edgefit check --built .output/server/index.mjs  # or the entry file
```

`--built` and `--entry` cannot be used together.

You don't need `--built` when the entry is already inside a Nitro output, for example when wrangler's `main` is `.output/server/index.mjs`. edgefit sees the `nitro.json` next to it and scans the output as build output. SvelteKit's and Astro's outputs have no such marker, so always pass `--built` for them, for example `--built .svelte-kit/cloudflare`.

## How the entry is found

For a directory, edgefit uses the `main` of a wrangler config inside it. Otherwise it looks for the first of these files:

- `index.mjs`
- `index.js`
- `_worker.js`
- `_worker.js/index.js`
- `worker.js`

From there it follows static and dynamic imports between the output chunks.

## Vercel Build Output API

`vercel build`, and the frameworks that target Vercel, write `.vercel/output`. Every function there is a `.func` folder with a `.vc-config.json`, and the ones with `"runtime": "edge"` run on the Edge runtime. `--built` takes the output folder, or its `functions` folder, and checks each Edge function:

```sh
npx vercel build
npx edgefit check --target vercel-edge --built .vercel/output
```

- The entry of each function is its `entrypoint`. Functions on the Node.js runtime, and a `.func` folder that is a symlink to another, are not checked twice or at all.
- Only `runtime` and `entrypoint` are read. The file also holds environment variables and secrets, so nothing else is kept, and a file that cannot be read is named in a note without its content.
- The settings line says `entries from .vercel/output (build output)`. A note says when the output is older than a source, the lockfile, `package.json` or the newest top-level entry of `src/`, so a report of old code is not taken for a fresh one.

With the `vercel-edge` target, the output is found without `--built` when the source gives no entry: the order is `--entry` or the config, then the middleware (when it [runs on the Edge runtime](/targets/vercel-edge#entry-detection)) and the Edge routes in the source, then `.vercel/output`. `--built` always uses the output.

Next.js 16 builds `middleware.ts` as an Edge function and `proxy.ts` as a Node.js one, so only the first is checked. The Edge bundles ship with sourcemaps, and findings are mapped to `next` and your own files. Since Next.js 16.5, the map that `vercel build` writes for a function leaves out the Turbopack chunks whose own map is an index map, so edgefit maps those lines through the map of the chunk in `.next`, which the build leaves in the project. Code that a bundler adds around your modules, such as the module Turbopack writes for a Node.js built-in (`t.exports = e.x("node:…", () => require(…))`) and its computed `import()` of chunks, has no file in the project. This code is listed under `build output`, not `your code`, so a warning about it is not a warning about your code. The same holds for output with no sourcemap at all: its findings point into the output and are owned by `build output`, unless a package can be read from the region markers. edgefit does not map Turbopack's module through the sourcemap, because the sourcemap can give it the file of the code before it. An `e.x(…)` call in your own module code is not such a module: it loads the module where your code needs it, so it stays at your file, as the next paragraph shows.

Turbopack loads a Node.js built-in as `e.x("node:timers", () => require("node:timers"), !0)`, and `await import('node:timers')` as a `Promise.resolve().then(…)` around it. edgefit reads both as the module, so a read from a Node.js module Vercel lacks is reported in the bundle, at the file of yours that wrote it. A static import of such a module does not build in a route, only in a middleware, so a route has to import it lazily to be built at all. The bundle also holds Next's own runtime code, and [`data/unreached.json`](/guide/findings#code-a-package-ships-and-the-target-does-not-run) says which of its uses do not run on Vercel.

## Netlify framework output

Frameworks that deploy to Netlify Edge write their functions to `.netlify`, in one of two layouts. `--built` takes `.netlify` or either folder:

```sh
npx edgefit check --target netlify-edge --built .netlify
```

- **`.netlify/edge-functions/manifest.json`.** The older layout, which `@sveltejs/adapter-netlify` 6 and earlier write with `edge: true`. The manifest names each function in `functions`, and the file is beside it (`render.js` for `"function": "render"`). Only those names are read, and a manifest that cannot be read is named in a note, without its content.
- **`.netlify/v1/edge-functions/`.** The Frameworks API layout, which `@sveltejs/adapter-netlify` 7 writes with `edge: true`. Every function in it is a function that sets its own routes with `export const config`, as `name.ts`, `name/index.ts` or `name/name.ts`. Maps and `import_map.json` are not functions.

With the `netlify-edge` target, the output is found without `--built`, and it is added to the functions of the project: Netlify deploys both, so both are entries. The settings line says `entries from netlify.toml, inline config and .netlify (build output)`, and a note says when the output is older than `netlify.toml`, a function of the project, the lockfile or `package.json`.

## Turn on sourcemaps

Without sourcemaps, findings point into the build chunks, which is rarely where you want to fix anything. With them, each finding is mapped back to the original file and package, and the chunks it was reached through become its chain. Code that the bundler wrote, such as Turbopack's module for a Node.js built-in, is not mapped and stays under `build output` (see [Vercel Build Output API](#vercel-build-output-api)):

```
error    unsupported  navigator.locks.request  (workerd)
       does not exist on the target
       task-lock@2.1.0  node_modules/task-lock/index.js:2:26
       via .output/server/index.mjs > .output/server/chunks/nitro/nitro.mjs > .output/server/chunks/routes/index.mjs > task-lock
```

edgefit picks up a `sourceMappingURL` comment (inline or pointing to a file), or a `.map` file next to the chunk.

::: tip Nitro and Nuxt
Build with `sourcemap: true`. Nitro also empties the mappings of server sourcemaps unless you set `experimental.sourcemapMinify: false`.
:::

When the maps have no mappings, the report adds a note saying so.

### Without sourcemaps

Recent Nitro builds mark the code of every module in a chunk with `//#region <path>` comments. When a chunk has no sourcemap, edgefit reads those markers to name the package a finding belongs to, so the report says `jose@6.2.12` instead of `your code`, and an [ignore rule](/guide/configuration#ignoring-findings) with `package` works.

The file and line still point into the chunk, because the markers name the original file but not the line inside it. Chunks without markers, such as those from older Nitro versions, stay unattributed.

```
error    unsupported  navigator.locks.request  (workerd)
       does not exist on the target
       jose@6.2.12  .output/server/_libs/jose.mjs:1875:34
       via .output/server/index.mjs > .output/server/_libs/jose.mjs > jose
```

## Polyfills the build injected

Framework presets for edge runtimes replace Node modules with [unenv](https://github.com/unjs/unenv) polyfills. After the build, there is no `node:fs` import left to find, only the polyfill. With sourcemaps, edgefit recognizes code bundled from unenv's `runtime/node` and `runtime/mock` folders and reports it as `mocked`, located in the unenv file:

```
error    mocked  node:fs  (workerd)
       is replaced by an unenv polyfill in the build, where missing members throw or do nothing
       unenv@2.0.0-rc.24  node_modules/unenv/dist/runtime/node/internal/fs/fs.mjs:1:1
       via .output/server/index.mjs > .output/server/chunks/nitro/nitro.mjs > .output/server/chunks/routes/index.mjs > unenv
```

This is the only way to see these, which is one more reason to keep sourcemaps on. Nitro keeps the `sources` this needs by default.

If a polyfill is known to be fine for how you use it, lower the level or ignore it:

```ts
export default defineConfig({
  ignore: [{ package: 'unenv', api: 'node:process', reason: 'only process.env is used' }],
});
```
