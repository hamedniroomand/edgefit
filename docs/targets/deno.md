---
description: 'Deno and Deno Deploy Node.js compatibility with edgefit: what the data covers, how import maps and npm: specifiers apply, and what differs on Deno Deploy.'
---

# Deno and Deno Deploy Node.js compatibility

Target names: `deno` and `deno-deploy`.

```sh
npx edgefit check --target deno --entry main.ts
```

::: warning Deno Deploy is shutting down
The [Deno blog of 2026-10-09](https://deno.com/blog/cloudflare) says: "Deno Deploy will continue operating for six months before shutting down." That is about six months after 2026-10-09.

It also says about the runtime: "We will support the Deno runtime for another year with monthly releases containing bug fixes and security updates." and "After that year we will end our development of the Deno runtime." Deno stays open source.

To move to Cloudflare Workers, see [Move from Deno Deploy to Workers](/guide/move-from-deno-deploy).
:::

`check` and `package` print a note for `deno-deploy`. They print none for `deno`, which still gets fixes. `edgefit targets` names both. The note does not change the counts or the exit code.

## What the data covers

- **Node API data** is the compatibility matrix's Deno `2.9.7` dump, compared with the same Node baseline.
- **Curated overrides** are read from Deno's `ext/node` polyfills at the same version. They cover stubs that call `notImplemented`, such as `v8.takeCoverage` and `cluster.fork`, stubs that do nothing, such as `test.run`, and members Deno lacks in modules the matrix does not cover, such as `v8.startCpuProfile` and `worker_threads.parentPort.close`. They also say that Deno has no `Bun` global, see [Deno and Bun in your own code](/guide/findings#deno-and-bun-in-your-own-code).

## Import maps and specifiers

edgefit reads `deno.json`, then `deno.jsonc`, from the project root.

- The import map, either `imports` or the file `importMap` points to, is applied to your own code.
- `npm:pkg@1/sub` resolves as `pkg/sub` from `node_modules`. Run `deno install` with `nodeModulesDir` set first, so the packages are on disk.
- In a Deno workspace, a member inherits the `imports` of the workspace root. The member's own entries win. Run edgefit from the member directory, or set `--root` to it.
- A `jsr:@scope/name` import that names a workspace member is followed through the `exports` of that member. The version range is not checked. A file of a member uses the import map of that member, below the map of the workspace root. Other `jsr:` packages are not read. They are reported as `unknown`, with the package name.

To use a different config file, set `deno: { configFile: 'path/to/deno.jsonc' }` in the edgefit config, or `false` to skip it.

## On targets that are not Deno

`workerd`, `bun` and `vercel-edge` also read the `deno.json` of the project root, so you can check a Deno project before you move it. Netlify Edge reads `netlify.toml` instead.

- The target resolves an import of your own code first, with `tsconfig.json` paths and `node_modules`. The import map, `npm:` and `jsr:` apply only to what is left.
- Packages are resolved with the export conditions of the target.
- Other `jsr:` packages than workspace members are `unknown`, and so are modules from a URL, which Deno loads and edgefit does not read.
- When an import of `deno.json` was applied, the report has a note. The build of that platform does not read these imports, so change them before you move.
- A package must be in `node_modules`. Set `"nodeModulesDir": "auto"` and run `deno install`. For an `npm:` specifier that only your code names, run `deno install --entrypoint` with your entry file.
- A `deno.json` that cannot be read does not stop these targets. If an import then fails, the error says so.

`deno: { configFile: false }` turns this off.

## Export conditions

Packages are resolved with `deno` and `node`, then `import` and `default`. `browser` fields are not applied.

## Deno Deploy

`deno-deploy` uses the Deno data and adds its own override layer on top.

Deno Deploy runs the standard Deno runtime with all permissions, so the layer blocks nothing today. The restrictions of Deno Deploy Classic, such as no subprocesses and a read-only file system, ended when Classic shut down on July 20, 2026.

Deploy runs Deno `2.5.0`, which is older than the data, so the report notes that APIs added since then are reported as supported.

Because its results currently match `deno`, `edgefit compare` leaves `deno-deploy` out unless you name it.
