---
description: 'Move a Deno Deploy project to Cloudflare Workers: find the code that Workers cannot run with edgefit, and see what to use in its place.'
---

# Move from Deno Deploy to Workers

On October 9, 2026, [Deno announced](https://deno.com/blog/cloudflare):

> Deno Deploy will continue operating for six months before shutting down. We will provide migration support for paying customers moving to Cloudflare Workers.

edgefit shows what your project needs to change before it runs on Workers. It does not deploy anything, and it does not rewrite your code.

The commands and the output on this page come from [a small sample project](https://github.com/hamedniroomand/edgefit/tree/main/test/fixtures/deno-move-app). It has an import map, an HTTP handler, a WebSocket, Deno KV and a cron job.

## Compare the two runtimes

edgefit reads your packages from `node_modules`. If your project has npm packages, set `"nodeModulesDir": "auto"` in `deno.json` and run `deno install` first.

Name your entry with `--entry`, because a Deno project has no wrangler config that names it yet:

```sh
npx edgefit compare deno workerd --entry main.ts
```

```
edgefit compare · entry main.ts

API                    deno  workerd
Deno.cron              –     ✗
Deno.env.get           –     ✗
Deno.openKv            –     ✗
Deno.readTextFile      –     ✗
Deno.serve             –     ✗
Deno.upgradeWebSocket  –     ✗

✓ supported  ~ mismatch or mocked  ✗ unsupported  ! missing per Web API data  ? unknown  – not reached, ignored or not checked
note (workerd): No wrangler config was found, so compatibility_date 2026-12-17 and the flags nodejs_compat are assumed. Set `workerd.compatibilityDate` and `workerd.compatibilityFlags` in the edgefit config, or point `workerd.wranglerConfig` at your wrangler config.
note (workerd): The imports of deno.json were applied. Workers builds do not read them, so move them to package.json before you deploy.

6 errors, 0 warnings
```

A `✗` is an API that the runtime does not have. A dash in the `deno` column is not a problem: edgefit found nothing to report for Deno there. See [Comparing targets](/guide/compare).

## Check for Workers

```sh
npx edgefit check --target workerd --entry main.ts
```

Each finding names the file and the line, and a `fix:` line where edgefit has a reviewed fix. Two of the six findings of the sample:

```
error    unsupported  Deno.openKv  (workerd)
       workerd has no Deno global
       your code  main.ts:4:23
       fix: Use a storage binding. Workers KV fits read-heavy data that may be eventually consistent, and Durable Objects fit strongly consistent, transactional storage.
       why https://developers.cloudflare.com/workers/platform/storage-options/
       see https://github.com/cloudflare/workerd/tree/v1.20261217.1/src/workerd/api/global-scope.h#L896-L1199

error    unsupported  Deno.serve  (workerd)
       workerd has no Deno global
       your code  main.ts:8:6
       fix: Export a default object with a `fetch` handler that takes the request and returns a `Response`.
       why https://developers.cloudflare.com/workers/runtime-apis/handlers/fetch/
       see https://github.com/cloudflare/workerd/tree/v1.20261217.1/src/workerd/api/global-scope.h#L896-L1199
```

## What the findings mean

- **`Deno.*`, "workerd has no Deno global".** This code has to change. The `fix:` line says what to use, and `why` links the Cloudflare page it comes from. A storage or a schedule change is a decision for you: read that page first.
- **A Node.js API**, such as `node:fs.watch`. Your code or a package calls something that Workers do not fully support. See [Reading findings](/guide/findings).
- **`unknown` on a `jsr:` package.** edgefit does not read that package, so it cannot say whether it works.
- **A URL**, such as `https://deno.land/std/path/mod.ts`, is an `unsupported` error. Workers do not load modules from a URL. Use the npm or the `jsr:` package in its place.
- **A note that the imports of `deno.json` were applied.** edgefit follows your import map so that it can check the code. A Workers build does not read it.
- **`Could not resolve`.** A package is not in `node_modules`. The message says what to run.

A finding without a `fix:` line has no reviewed fix yet. A clean report does not prove that the project works, see [Limitations](/guide/limitations).

## Move the imports

Change the imports that only Deno reads:

- Add npm packages to the `dependencies` of `package.json`.
- Add a `jsr:` package with `npx jsr add`, for example `npx jsr add @std/path`.
- Write path aliases such as `@/` as `paths` in `tsconfig.json`:

```json
{
  "compilerOptions": { "paths": { "@/*": ["./src/*"] } }
}
```

## Settings to start with

Add a `wrangler.jsonc` file. This one fits the sample:

```jsonc
{
  "name": "sample-app",
  "main": "main.ts",
  "compatibility_date": "2026-12-17",
  // For each `Deno.cron` job.
  "triggers": { "crons": ["0 3 * * *"] },
  // For `Deno.openKv`, if you choose Workers KV.
  "kv_namespaces": [{ "binding": "KV", "id": "<your-namespace-id>" }],
}
```

- `compatibility_date` sets the behaviour of the runtime. With this date, [`nodejs_compat` is on by default](https://developers.cloudflare.com/workers/runtime-apis/nodejs/process/), so `process.env` holds your variables and secrets.
- Keep only the settings that your project needs. Cloudflare's docs explain [cron triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/), [the storage products](https://developers.cloudflare.com/workers/platform/storage-options/) and [the config file](https://developers.cloudflare.com/workers/wrangler/configuration/).

edgefit now finds the entry and the settings in this file, so the command is shorter:

```sh
npx edgefit check --target workerd
```

The report has the same six errors until you change the code. Run the command again after each change, or [add it to your pull requests](/guide/ci).
