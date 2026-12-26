---
description: 'edgefit config reference: every option of edgefit.config.ts, ignore, levels, workerd, bun, deno, netlify and env, with validation rules.'
---

# Config options

Every option of `edgefit.config.ts`. For examples and explanations, see [Configuration](/guide/configuration).

```ts
import { defineConfig } from 'edgefit';

export default defineConfig({
  targets: ['workerd'],
  entry: 'src/index.ts',
  workerd: { compatibilityDate: '2026-04-01', compatibilityFlags: ['nodejs_compat'] },
  bun: { version: '1.5.0' },
  deno: { configFile: 'deno.json' },
  ignore: [{ package: 'chokidar', reason: 'dev server only' }],
  levels: { mocked: 'error', unknown: 'warning' },
  conditions: [],
});
```

## Top level

| Option       | Type                               | Default       | Description                                                                               |
| ------------ | ---------------------------------- | ------------- | ----------------------------------------------------------------------------------------- |
| `targets`    | `TargetKey[]`                      | `['workerd']` | `workerd`, `bun`, `deno`, `deno-deploy`, `netlify-edge`, `vercel-edge`. Must not be empty |
| `entry`      | `string \| string[]`               | each target's | Entry points or globs, relative to the root. Applies to every target                      |
| `ignore`     | `IgnoreRule[]`                     | `[]`          | Findings to leave out of the report                                                       |
| `levels`     | `Partial<Record<Category, Level>>` | see below     | Level per category: `error`, `warning` or `off`                                           |
| `conditions` | `string[]`                         | `[]`          | Extra export conditions, checked before the target's own                                  |
| `workerd`    | `WorkerdOptions`                   |               | Cloudflare Workers settings                                                               |
| `bun`        | `BunOptions`                       |               | Bun settings                                                                              |
| `deno`       | `DenoOptions`                      |               | Settings for `deno` and `deno-deploy`                                                     |
| `netlify`    | `NetlifyOptions`                   |               | Settings for `netlify-edge`                                                               |
| `env`        | `EnvOptions`                       |               | Constants a bundler replaces, see below                                                   |

## `ignore`

| Field     | Type     | Description                                                                       |
| --------- | -------- | --------------------------------------------------------------------------------- |
| `package` | `string` | Package name. `.` means your own code                                             |
| `api`     | `string` | API as shown in reports, such as `node:fs.watch`. A trailing `*` matches a prefix |
| `reason`  | `string` | Why. Not used by edgefit, but the next reader will thank you                      |

Each rule needs `package`, `api`, or both. `edgefit check` prints a note for a [rule that matches nothing](/guide/configuration#rules-that-match-nothing).

## `levels`

| Category      | Default   |
| ------------- | --------- |
| `unsupported` | `error`   |
| `mocked`      | `error`   |
| `mismatch`    | `warning` |
| `web`         | `warning` |
| `unknown`     | `warning` |

A finding in code that [runs only in some cases](/guide/findings#code-that-runs-only-in-some-cases) is a warning also when its category has the level `error`. `off` hides it too.

## `workerd`

| Field                | Type              | Default                                                       |
| -------------------- | ----------------- | ------------------------------------------------------------- |
| `compatibilityDate`  | `string`          | the project config's, then the data's                         |
| `compatibilityFlags` | `string[]`        | the project config's, then the data's                         |
| `wranglerConfig`     | `string \| false` | see below. `false` reads no project config                    |
| `environment`        | `string`          | none, the top level or the default mode. `--env` wins over it |

The project config is [`cloudflare.config.ts`](/targets/workerd#cloudflare-config-ts) in the root, else `wrangler.jsonc`, `wrangler.json` or `wrangler.toml`. A path in `wranglerConfig` names a wrangler config, which then wins over `cloudflare.config.ts`. With a `cloudflare.config.ts`, `environment` is its mode. edgefit runs that file, see [cloudflare.config.ts](/targets/workerd#cloudflare-config-ts).

## `bun`

| Field     | Type     | Default                                        |
| --------- | -------- | ---------------------------------------------- |
| `version` | `string` | `packageManager: "bun@x"`, then `.bun-version` |

## `deno`

| Field        | Type              | Default                                                                                                                                                |
| ------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `configFile` | `string \| false` | `deno.json`, then `deno.jsonc` in the root. `false` skips it. Also [read by the targets that are not Deno](/targets/deno#on-targets-that-are-not-deno) |

## `netlify`

| Field        | Type              | Default                                                         |
| ------------ | ----------------- | --------------------------------------------------------------- |
| `configFile` | `string \| false` | `netlify.toml` in the root. `false` skips it and its import map |

## `env`

| Field      | Type     | Default   | Description                                                                                                                                                                                                                                                     |
| ---------- | -------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV` | `string` | by target | What `process.env.NODE_ENV` is replaced with. Code the value rules out is not checked. `production` on `workerd`, `netlify-edge` and `vercel-edge`; not fixed on `bun`, `deno` and `deno-deploy`. On `workerd`, a wrangler `define` of it replaces `production` |

## Validation

The config is validated when it is loaded. Unknown targets, unknown categories, invalid levels and ignore rules without `package` or `api` are rejected with exit code `2` and a message naming the problem.
