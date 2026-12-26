---
description: 'Cloudflare Workers Node.js compatibility with edgefit: your compatibility date and nodejs_compat flag from wrangler or cloudflare.config.ts, checked against workerd data.'
---

# Cloudflare Workers Node.js compatibility

Target name: `workerd`. This is the default target.

```sh
npx edgefit check --target workerd
```

## cloudflare.config.ts

The [`cf` CLI](https://developers.cloudflare.com/cf/projects/cloudflare-config/) of Cloudflare reads `cloudflare.config.ts`, and no wrangler config. When the project root has that file, edgefit reads it too:

- `worker.entrypoint` as the entry point, when no `--entry` or config `entry` is given. It is a path, or an import with `type: 'cf-worker'`
- `worker.compatibilityDate`
- `worker.compatibilityFlags`

The settings line says `(from cloudflare.config.ts)`, and the fixes name `compatibilityDate` and `compatibilityFlags`, the keys of this file. Only this name in the project root counts, as for `cf`.

**edgefit runs this file.** It is a TypeScript module, so edgefit bundles it and imports it, with everything that it imports. The Worker that a `cf-worker` import names is not run. The project's dependencies must be installed, because the file usually imports `cf/config`. Check a project only when you trust its code. The file is loaded only for the `workerd` target, and [`edgefit package`](/guide/packages) never loads it.

The default export can be an object, a promise or a function, and `worker` can be one of the three too. A function gets `isPreview: false` and the mode of a production deploy. `--env <name>`, or [`workerd.environment`](/reference/config#workerd), gives the mode in its place:

```sh
edgefit check --env staging
```

```
settings compatibility_date 2026-12-01, flags: nodejs_compat (from cloudflare.config.ts, mode staging)
```

Without a name, the mode is what `cf deploy` gives:

- `production` when `package.json` lists `@cloudflare/vite-plugin`, because Vite builds the project then.
- No mode in any other project, where wrangler builds it.

edgefit does not read the `CLOUDFLARE_ENV` variable. Without Vite, `cf` takes the mode from it when you give no `--mode`, so pass `--env` with the same name. A file that does not read the mode gets a note when you pass `--env`.

A config that cannot be loaded, has no default export, or has a value of a wrong type stops the run with exit code 2. edgefit does not fall back to other settings.

With `cloudflare.config.ts` and a wrangler config in the root, `cloudflare.config.ts` wins, also over `.wrangler/deploy/config.json`. No value of the wrangler config is used, and a note says when its date or flags differ. To check the wrangler config, set [`workerd.wranglerConfig`](/reference/config#workerd) to its path. `wranglerConfig: false` reads neither file.

edgefit does not read the build settings:

- `wrangler.config.ts`, where `cf migrate` puts `alias`, `define` and `noBundle`. A note says so when the file exists. For a module that an alias replaces, add an [`ignore`](/reference/config#ignore) rule, or set [`workerd.wranglerConfig`](/reference/config#workerd) to a wrangler config with the same alias.
- `vite.config.ts`. The `config` option of the Cloudflare Vite plugin can change the Worker there.

## Wrangler integration

If the project root has a `wrangler.jsonc`, `wrangler.json` or `wrangler.toml`, and no [`cloudflare.config.ts`](#cloudflare-config-ts), edgefit reads:

- `main` as the entry point, when no `--entry` or config `entry` is given. It is read relative to the config it is written in
- `compatibility_date`
- `compatibility_flags`
- `alias` and `define`, see [alias and define](#alias-and-define)

edgefit reads the top level, unless you name an [environment](#environments).

A build can leave a deploy config for wrangler to use instead: `.wrangler/deploy/config.json` points to it. Nitro 3 does this and writes no config in the project root. edgefit follows the redirect first, like wrangler, so a Nitro build needs no `--entry` and its compatibility date and flags are read from `.output/server/wrangler.json`.

The report header shows where the settings came from:

```
settings compatibility_date 2026-12-17, flags: nodejs_compat (from wrangler.jsonc)
```

Without a wrangler config or a `cloudflare.config.ts`, edgefit uses the settings the compatibility data was generated with (its date and `nodejs_compat`), and says so in a note in the report and in the JSON `notes`. A wrangler config that has no `compatibility_flags` enables none, as on Workers. One with no `compatibility_date` gets the data's date, with a note. You can override any of this in the [config file](/guide/configuration#cloudflare-workers).

## alias and define

wrangler gives `alias` and `define` to its bundler, so edgefit uses them too. They apply to your code and to packages, on the `workerd` target only. The settings line says when the config has one, as `alias and define from wrangler.jsonc`.

```jsonc
{
  "alias": { "bad-lib": "./src/shim.ts" },
  "define": { "IS_NODE": "false" },
}
```

With this config, `import 'bad-lib'` is checked as `src/shim.ts`, and `if (IS_NODE) { ... }` is not checked. The `via` line of a finding in the replaced module shows the alias: `src/index.ts > bad-lib (alias src/shim.ts)`.

`alias` follows wrangler:

- A key matches a whole specifier. `lib` does not match `lib/sub`, and `fs` does not match `node:fs`.
- A key can be a Node.js module. `nodejs_compat` makes no difference.
- A relative path starts at the folder of the wrangler config. With the config that a build wrote for `.wrangler/deploy/config.json`, it starts at the project root.
- The value is resolved as `require()` resolves it in Node.js. So a path needs its extension when the file is TypeScript, and a package gives its `require` or `node` export, not its `workerd` export.
- The check fails when an imported alias cannot be resolved, or points to a Node.js module. wrangler does not build these.

`define` replaces a name that no code declares, such as `IS_NODE` or `process.env.MODE`. A local variable, parameter or import with that name stays as it is, and so does `globalThis.IS_NODE`. edgefit decides a test on a value that is a string, a number, a boolean or `null`. A value that is another name or an object does not decide a test.

A `define` of `process.env.NODE_ENV` replaces the default `production`. [`env.NODE_ENV`](/guide/configuration#environment) of the edgefit config wins over it.

edgefit does not use either field when the config sets `no_bundle: true`, or for a Pages project, because wrangler does not use them there. For an [environment](#environments), `define` comes from the environment only, and `alias` from the top level only.

## Environments

A wrangler config can have [environments](https://developers.cloudflare.com/workers/wrangler/environments/). Pass `--env <name>` to check one, as you pass it to wrangler. You can also set [`workerd.environment`](/reference/config#workerd) in the config file. The flag wins, and `--env=""` means the top level.

```sh
edgefit check --env production
```

edgefit reads each field as wrangler does:

| Field                    | In an environment                                     |
| ------------------------ | ----------------------------------------------------- |
| `main`                   | Its own, else the top level                           |
| `compatibility_date`     | Its own, else the top level                           |
| `compatibility_flags`    | Its own, else the top level. `[]` turns all flags off |
| `no_bundle`              | Its own, else the top level                           |
| `define`                 | Its own only. The top level's `define` does not apply |
| `alias`                  | The top level only                                    |
| `pages_build_output_dir` | The top level only                                    |

The settings line names the environment:

```
settings compatibility_date 2024-01-01, flags: none (from wrangler.jsonc, env production)
```

With no environment, edgefit checks the top level. It adds a note when an environment changes one of the values above and so changes the check:

```
wrangler.jsonc sets other values for production. Pass --env production to check them.
```

An environment that changes only bindings or variables gets no note. A `compatibilityDate` or `compatibilityFlags` in the edgefit config wins over every environment.

- An unknown name stops the run with exit code 2, and the message lists the names in the config. This is also so for a config with no `env` section, where wrangler only warns and deploys the top level.
- `--env` stops the run when there is no wrangler config, or when the run does not check the `workerd` target.
- edgefit does not read the `CLOUDFLARE_ENV` variable, which wrangler uses when it has no `--env`. Pass `--env` with the same name.
- A config that a build wrote for `.wrangler/deploy/config.json` has its environment applied already. `--env` takes only the name that the build was for. For another one, build with that environment. Cloudflare's Vite plugin takes it from `CLOUDFLARE_ENV`. Some builds, such as Nitro's, do not write their environment. Then `--env` changes nothing, as for wrangler, and a note says so.
- A Pages project has only `preview` and `production`. Pages picks one from the branch that you deploy, so `wrangler pages deploy` has no `--env`. When the config does not have the environment you name, Pages uses the top level.

## Cloudflare Pages

A Pages config has `pages_build_output_dir` and no `main`. With no `--entry` or config `entry`, edgefit looks for the server code that Pages runs, in this order:

1. `<pages_build_output_dir>/_worker.js`, a file, or a folder with an `index.js`. This is build output, so edgefit checks it as `--built` does. Nitro and Nuxt write it with the `cloudflare_pages` preset. The SvelteKit and Astro Cloudflare adapters write it too.
2. Every `.js`, `.mjs`, `.ts`, `.tsx` and `.jsx` file in the `functions/` folder. Pages ignores `functions/` when `_worker.js` exists, so edgefit does too.

For a Pages project, edgefit does not guess other files, such as `src/index.ts`, and does not use the entries of other targets. The folder that `pages_build_output_dir` names is the Pages output folder. A worker is a `_worker.js` file, or a `_worker.js/index.js` file. When edgefit finds no server code, there are four outcomes:

- **Static files only.** The Pages output folder holds at least one file that is not a dotfile or `nitro.json`, and has no `_worker.js`. The project has no `functions/` folder. The Pages output folder has no Nitro marker (`nitro.json`), or the marker names a static preset. Nitro marks these presets as static: `static`, `cloudflare-pages-static`, `github-pages`, `gitlab-pages`, `netlify-static`, `vercel-static`, `zeabur-static` and `zerops-static`. A name with `_` in place of `-` is the same preset. A file that is not JSON, or that names no preset, is not a marker. Pages serves the folder as static files, so there is no server code to check. The workerd target gives a clean result and one note: `Pages serves dist as static files, so there is no server code to check on workerd.` The note names your Pages output folder in place of `dist`. The text report and the `notes` of the workerd target in the JSON report show the note. The report shows `no server code` and no module, and the JSON `entries` list is empty. The other targets run as before.
- **A Nitro build without a worker.** The marker in the Pages output folder names a preset that is not static, and the folder has no worker. Any preset that is not in the list above counts as a server preset. The check fails with `No entry point to scan.` The advice names the marker, its preset and its build date. It also names `.output/nitro.json` when that file has another preset and a later build date, because the last build wrote its files there. For a `cloudflare-pages` marker, the advice says that a static build writes no worker, and names `NITRO_PRESET=cloudflare-pages-static` for static files only. For any other preset, the advice asks for a build with `NITRO_PRESET=cloudflare_pages`. When the Pages output folder has no marker, edgefit reads `.output/nitro.json` instead.
- **No output yet.** The Pages output folder does not exist, or holds no file other than dotfiles and `nitro.json`. The check fails with `No entry point to scan.` The advice tells you to build the project, or to check `pages_build_output_dir`. It names the framework when `package.json` lists one. See [framework build output](/guide/built-output).
- **Anything else.** The `_worker.js` folder has no `index.js` file, or the `functions/` folder has no file that Pages runs. The check fails with `No entry point to scan.` The advice says what each of them needs.

## Compatibility date and flags

Workers turns on native Node modules one by one, gated by compatibility flags that become defaults at a given date when `nodejs_compat` is on. For example, `fs` is native from `2025-09-15` with `enable_nodejs_fs_module`, and `child_process` from `2026-03-17`.

A module that is not native at your date and flags is reported as `mocked`, because wrangler bundles an unenv polyfill in its place. A constant value that the polyfill provides, such as `EOL` from `node:os`, is not reported. Moving your compatibility date forward often clears a group of findings at once.

## What the data covers

- **Node API data** from workers-nodejs-compat-matrix, generated with workerd `1.20261217.1`.
- **Curated overrides** for APIs that the matrix reports as present but that throw or do nothing when called. Some examples:

| API                    | Result        | Why                                                                 |
| ---------------------- | ------------- | ------------------------------------------------------------------- |
| `node:fs.watch`        | `unsupported` | throws `ERR_UNSUPPORTED_OPERATION`                                  |
| `node:child_process.*` | `unsupported` | throws `ERR_METHOD_NOT_IMPLEMENTED`; Workers cannot spawn processes |
| `node:dgram`           | `mocked`      | sockets accept calls but never send or receive                      |
| `node:readline`        | `mocked`      | functions are no-ops; interfaces never emit input                   |
| `node:tls.connect`     | `mismatch`    | throws for some options, such as `ALPNProtocols`                    |

An entry with the status `mismatch` can name the options that make a call fail. Then only a call that passes one of them is a finding, and an option that fails only from a compatibility date follows your date and flags. A call that passes an option that fails at every date and with every flag, such as `ALPNProtocols` or `rejectUnauthorized: false` for `node:tls.connect`, always throws, so it is `unsupported`, an error. A call that passes only an option that a flag can turn off, such as `checkServerIdentity`, stays a `mismatch` warning.

The overrides also say that the globals `window`, `document`, `HTMLAnchorElement`, `Deno` and `Bun` are missing, and the [DOM globals](/targets/#dom-globals) list adds the other DOM globals. So code behind a check such as `typeof window !== 'undefined'` is guarded. A call, a construction or a member of one of these globals through the global object, such as `globalThis.document.title`, is a finding when no check protects it. A read of one of them by its bare name, such as `document.title`, is a finding only when it runs as the module loads, see [Browser globals by their bare name](/guide/findings#browser-globals-by-their-bare-name). In your own code, a bare read of `Deno` or `Bun` is a finding also in a function, see [Deno and Bun in your own code](/guide/findings#deno-and-bun-in-your-own-code).

The matrix does not list `node:cluster`, `domain`, `inspector`, `punycode`, `repl`, `tty`, `v8`, `vm`, `wasi` and `worker_threads`. The overrides record that each of them loads with `nodejs_compat` at compatibility date 2026-12-17, so an import of one gives no finding at a date from which the module is native (see the gates above). Their members are not measured, so a use of a member is an `unknown` warning, unless an `apis` entry covers it.

The full list is in `data/overrides/workerd.json` in the package. Each entry links to the workerd source file it was read from.

## Calls in global scope

Workers does not allow some operations while a Worker starts, in its global scope. When a module does one of them as it loads, the Worker does not start at all, and `wrangler deploy --dry-run` does not tell you. workerd says:

```
Disallowed operation called within global scope. Asynchronous I/O (ex: fetch() or connect()), setting a timeout, and generating random values are not allowed within global scope.
```

edgefit reports such a call as `unsupported`, an error, with the detail `is not allowed in global scope; the Worker does not start`. The same call in a handler gives no finding.

```js
const id = crypto.randomUUID(); // error
export default { fetch: () => new Response(crypto.randomUUID()) }; // no finding
```

These are the calls:

- Random values: `crypto.randomUUID`, `crypto.getRandomValues` and `await crypto.subtle.generateKey`, and from `node:crypto` also `randomFillSync`, `generateKeySync`, and `randomBytes`, `pseudoRandomBytes` and `randomInt` without a callback.
- Timers: `setTimeout`, `setInterval`, `setImmediate` and `AbortSignal.timeout`, the same from `node:timers`, and `clearTimeout` and `clearInterval` of a timer named by a number.
- Awaited only: `await fetch()`, `await caches.default.match()`, `put()` and `delete()`, `await scheduler.wait()`, and `await` of `setTimeout`, `setImmediate` or `scheduler.wait` from `node:timers/promises`. Without `await`, or with a `catch`, the Worker starts.
- Connections: `new WebSocket()` and `connect()` from `cloudflare:sockets`.

A call runs in global scope when it is at the top of a module, or in a static part of a class. A module that is loaded only by `import()` or `require()` in a function runs when the function does, so its calls are not reported. What is not seen is in [Limitations](/guide/limitations#calls-in-global-scope).

## Code from a string or from bytes

Workers does not run code from a string, or compile WebAssembly from bytes, in a request:

```
Code generation from strings disallowed for this context
WebAssembly.Module(): Wasm code generation disallowed by embedder
```

Both work while a module loads, from compatibility date 2025-06-01 or with the `allow_eval_during_startup` flag. `disallow_eval_during_startup` turns them off.

```js
const add = new Function('a', 'b', 'return a + b'); // no finding
export default { fetch: () => new Response(eval('1 + 1')) }; // error
```

| Call                                                          | In a request                         |
| ------------------------------------------------------------- | ------------------------------------ |
| `eval`, `Function(string)`, `(async () => {}).constructor(x)` | `unsupported`                        |
| `WebAssembly.compile`, `new WebAssembly.Module(bytes)`        | `unsupported`                        |
| `WebAssembly.instantiate(bytes)`                              | `mismatch`, as a module instantiates |

edgefit reports `WebAssembly.instantiate` when its source is not an imported `.wasm` file, but it cannot tell whether a parameter holds bytes or a module, so that is a warning. Import the `.wasm` file and pass the module.

A call is not a finding as a module loads when no function is around it, so a branch, a loop or a `try` does not matter. A function that is called where it is written, such as `(() => eval('1'))()`, counts as the module too. In a module that only a function loads, by `import()` or `require()`, each call is a finding. So is each call in any other function, and a field of a class instance. In a function of a package, the finding is a warning (`mismatch`) while the date and the flags allow the call at load: `new Ajv().compile(schema)` works at the top of your module and throws in a handler, and edgefit cannot tell where you call it. In your own code, and in a module that only a function of your own code loads, it is an error. A compile that a top-level `await` waits for does not finish, so `await WebAssembly.compile(bytes)` at the top of a module is a finding at each date.

The `Function` constructor can be reached in other ways, and each is the same finding:

- `Function.call(null, code)`, `Function.apply(this, list)` and `Reflect.construct(Function, list)`.
- `new (Function.bind.apply(Function, [null, code]))()`, which a compiler writes for `new Function(...list)`, and `new (Function.bind(null, code))()`.
- A call or `new` of a name that holds `Function`, or the constructor of a function that is written there, such as `const AsyncFunction = (async () => {}).constructor` or `Object.getPrototypeOf(async function () {}).constructor`. The name is a `const`, or a `let` or a `var` that is not set again.
- A call or `new` of a condition, such as `new (async ? AsyncFunction : Function)(code)`, when both branches are such a constructor.

A test such as `fn instanceof AsyncFunction` is not a call. `fn.apply(…)` of another function calls that function, so it is no finding.

`Function('return this')` in each of these forms, `new Function()` and `eval()` give no finding. A call in a `try` whose `catch` does not throw again is [guarded](/guide/findings#guarded-usages), as in a test for `eval`. What is not seen is in [Limitations](/guide/limitations#code-from-a-string-or-from-bytes).

## Modules from a URL

A Worker does not load a module from a URL, such as `import { join } from 'https://deno.land/std/path/mod.ts'`. `wrangler deploy` leaves the import in its output, and the Worker then does not start (`No such module`). So it is an `unsupported` error. Install the package from npm, or copy the file into the project. See [Limitations](/guide/limitations#jsr-packages-and-modules-from-a-url) for `import()` and `alias`.

## Export conditions

Packages are resolved with `workerd`, `worker` and `browser`, then `import`, `require` and `default`. A package with a Workers-specific build is checked on that build.
