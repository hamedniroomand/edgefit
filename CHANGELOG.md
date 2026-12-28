# Changelog

## 0.16.15

### Patch Changes

- [#626](https://github.com/hamedniroomand/edgefit/pull/626) [`a7cc44e`](https://github.com/hamedniroomand/edgefit/commit/a7cc44e936d28e760a2679bb8c46183829a451f5) - A use behind a `?.` after a global that the target lacks, such as `return globalThis.document?.querySelector('a')`, is now a warning and not an error. The message says that the expression gives `undefined`. It stays an error when the code reads a member of that value, calls it or destructures it.

- [#628](https://github.com/hamedniroomand/edgefit/pull/628) [`404ac97`](https://github.com/hamedniroomand/edgefit/commit/404ac979a838ba995039e50a50dce7f55a2d2357) - A call in `bullmq` that runs only when a processor is a file path, and the `gcloud` and executable calls of `google-auth-library`, are now warnings that say when they run, not errors. So `bullmq`, `@google-cloud/storage` and `firebase-admin/auth` pass `edgefit check` on Workers. `compare` shows `conditional` for such a warning.

- [#627](https://github.com/hamedniroomand/edgefit/pull/627) [`35e397d`](https://github.com/hamedniroomand/edgefit/commit/35e397d5aa452e399623a3b00fc3ba58af1b8d98) - `mongodb` with `autoEncryption` and `postgres` with `sslnegotiation` are errors again on Workers. Before, `autoEncryption` passed with no finding. The data about code that a target never runs now covers `nodemailer` 11.4.0, `mongodb` 8.0.0, `@supabase/auth-js` 2.121.0, `postgres` 4.4.0, `mysql2` 3.27.0, `got` 16.3.2 and `postal-mime` 4.3.0, so their default use passes again.

- [#629](https://github.com/hamedniroomand/edgefit/pull/629) [`31846ef`](https://github.com/hamedniroomand/edgefit/commit/31846ef3c6f2c182dd899baab810632e3468f041) - Add the newest releases to the data about code that a target never runs and modules that a package stores: `postal-mime` 4.3.1, `nodemailer` 11.4.1, and `bullmq` 6.9.3.

- [#624](https://github.com/hamedniroomand/edgefit/pull/624) [`9f9ce8c`](https://github.com/hamedniroomand/edgefit/commit/9f9ce8c1e4852eca5aeca913a749b82028cfdd60) - An import from `http://` or `https://` is an `unsupported` error on `workerd`, `bun` and `vercel-edge`, which do not load a module from a URL. It was an `unknown` warning, so `edgefit check` passed a Worker that does not start. The Deno targets and `netlify-edge` keep `unknown`.

- [#623](https://github.com/hamedniroomand/edgefit/pull/623) [`cb90ef9`](https://github.com/hamedniroomand/edgefit/commit/cb90ef9e8c73e3af7db9ce6edcae96ac33bad67d) - `vercel-edge` no longer takes `middleware.ts` as an entry in a project without Next.js, unless the file sets `runtime: 'edge'` or `.vercel/project.json` says that the project was created before 2026-09-01. Vercel's Routing Middleware runs on Node.js by default now, so these files gave false errors. The report says why the file is not checked. An older Vercel project may still run it on the Edge runtime: pass `--entry middleware.ts` to check it. Next.js projects are unchanged. edgefit also reads a `config` written with `satisfies` or `as const`.

## 0.16.14

### Patch Changes

- [#602](https://github.com/hamedniroomand/edgefit/pull/602) [`c6d8b6e`](https://github.com/hamedniroomand/edgefit/commit/c6d8b6e8e1cd8686608b204ed5c68aeef187e431) - The `workerd` target reads `cloudflare.config.ts`, the config of Cloudflare's `cf` CLI, for the entry, the compatibility date and the flags. It wins over a wrangler config, and `--env <name>` gives its mode. edgefit runs this file, with everything that it imports.

- [#621](https://github.com/hamedniroomand/edgefit/pull/621) [`1403f84`](https://github.com/hamedniroomand/edgefit/commit/1403f845cf061d0b26189dd4793feab0dfa7265c) - `workerd`, `bun` and `vercel-edge` apply the import map and the `npm:` and `jsr:` specifiers of `deno.json` to imports that they cannot resolve themselves, with a note in the report. `edgefit compare` no longer says that nothing was found when a target could not be checked. A module that is imported from a URL is now an `unknown` warning on every target, because edgefit does not read it.

- [#622](https://github.com/hamedniroomand/edgefit/pull/622) [`ed9b6d2`](https://github.com/hamedniroomand/edgefit/commit/ed9b6d287e86a74774da6c29d073fba9fd00f4b5) - `workerd` findings for `Deno.serve`, `Deno.env`, `Deno.cron`, `Deno.openKv`, the file reads, `Deno.upgradeWebSocket` and `Deno.Command` say what to use in Workers. A new guide shows how to move from Deno Deploy to Workers.

- [#608](https://github.com/hamedniroomand/edgefit/pull/608) [`8984337`](https://github.com/hamedniroomand/edgefit/commit/89843374a4d17e093023c86c792b63836940590d) - An unexpected error exits with `3`, not with `1`. With `--format json`, `check`, `compare`, `diff` and `package` print an error document on stdout for exit codes `2` and `3`.

- [#614](https://github.com/hamedniroomand/edgefit/pull/614) [`292749f`](https://github.com/hamedniroomand/edgefit/commit/292749f712b0af69d4aec4005aa76d90faf2644a) - Reports suggest a fix for `sharp`, `bcrypt`, `jsdom`, `undici` and `puppeteer` findings on workerd.

- [#615](https://github.com/hamedniroomand/edgefit/pull/615) [`b354126`](https://github.com/hamedniroomand/edgefit/commit/b35412678eba1438aa65cf907a32424308449434) - Reports suggest a fix for `better-sqlite3`, `sqlite3`, `node-cron`, `@sentry/node` and Azure SDK findings on workerd.

- [#604](https://github.com/hamedniroomand/edgefit/pull/604) [`5a79bac`](https://github.com/hamedniroomand/edgefit/commit/5a79bac65f3c2b7f617be276457f31b9314c98f2) - Report code from a string that reaches the `Function` constructor in another way, such as `Function.apply(this, list)`, `Function.call`, `Reflect.construct(Function, list)`, a `const` that holds `Function` or the constructor of an async function, or a condition between them. On `vercel-edge`, `Function.apply`, `Function.call`, `Reflect.construct` and a bound `Function` are now errors too. On `workerd` a package such as `handlebars` or `eta` now gets a warning, and your own code an error. The calls in `zod` and `core-js` that do not run or do not fail on Workers are listed as not reached. A check that passed before can now report an error.

- [#603](https://github.com/hamedniroomand/edgefit/pull/603) [`3e83aca`](https://github.com/hamedniroomand/edgefit/commit/3e83acabacc28d8d3d93c269f2ae17824647a00d) - A file with a long chain of an operator, such as a long string that is built with `+`, no longer stops the check with `RangeError: Maximum call stack size exceeded`. A large file such as `typescript.js` no longer takes minutes. A file whose code is still too deep to read, such as a very long chain of calls, is reported as one that cannot be checked.

- [#609](https://github.com/hamedniroomand/edgefit/pull/609) [`0eafded`](https://github.com/hamedniroomand/edgefit/commit/0eafded1c1e477765f74f8d3cf6e11535a27163a) - The text report of `edgefit package` says why a target does not pass: it lists the findings, and `--verbose` adds the file and the import chain. The findings in the JSON result have `location`, `chain` and `suggestion`.

- [#618](https://github.com/hamedniroomand/edgefit/pull/618) [`c696135`](https://github.com/hamedniroomand/edgefit/commit/c696135fd83670f6e9bb6deafdde5ea414f5b09e) - `check` and `package`, and a `compare` that names the target, print a note for `deno-deploy`, which is shutting down, and for `vercel-edge`, whose runtime setting is deprecated in Next.js 16.3. `edgefit targets` also names the end of the Deno runtime. Exit codes do not change.

- [#610](https://github.com/hamedniroomand/edgefit/pull/610) [`cbfad80`](https://github.com/hamedniroomand/edgefit/commit/cbfad800bcc95df37143ca9651dc5ae66007111a) - `check` prints a note for each `ignore` rule that matches no finding, and lists these rules as `unusedIgnoreRules` in the JSON report. With `--verbose` it shows how many findings each rule hides.

- [#611](https://github.com/hamedniroomand/edgefit/pull/611) [`a92d349`](https://github.com/hamedniroomand/edgefit/commit/a92d349201efb7ebd75b532922d0a541e882084f) - When `check` or `compare` finds no entry at a workspace root, it lists the members that have a deploy config, with a `--root` command for each. An `--entry` that points into such a member gets a note.

- [#599](https://github.com/hamedniroomand/edgefit/pull/599) [`16bb81f`](https://github.com/hamedniroomand/edgefit/commit/16bb81f18a5fa566da8e8b251bdf3354e4857340) - Apply `alias` and `define` of the wrangler config on `workerd`. An aliased module is checked in place of the module that it replaces, and code that a `define` removes is not checked. A `define` of `process.env.NODE_ENV` replaces the default `production`. A wrangler config whose `alias` or `define` is not a table of strings now fails the check, as wrangler does.

- [#600](https://github.com/hamedniroomand/edgefit/pull/600) [`4bcc162`](https://github.com/hamedniroomand/edgefit/commit/4bcc1624a59d0f4c59462fbd14fcf964c2911540) - `check` and `compare` can check a wrangler environment, with `--env <name>` or `workerd.environment`. Without one, a note names the environments that change the check. The GitHub Action has an `environment` input.

## 0.16.13

### Patch Changes

- [#595](https://github.com/hamedniroomand/edgefit/pull/595) [`8e54ee4`](https://github.com/hamedniroomand/edgefit/commit/8e54ee4de74ebf196c6bf9dd22dc03358fdcba1e) - Report `eval`, `new Function` with code, and WebAssembly compiled from bytes on `workerd`. Workers refuses them in a request and allows them only while a module loads, from compatibility date 2025-06-01. In your own code the finding is an error. In a function of a package, such as `ajv`, it is a warning, because the call works at the top of a module and throws in a handler. A check that passed before can now report an error.

- [#592](https://github.com/hamedniroomand/edgefit/pull/592) [`ea7754d`](https://github.com/hamedniroomand/edgefit/commit/ea7754d78aa25923d00ec75d66e835a2a65f3a60) - Report a call that Workers does not allow in global scope, such as `crypto.randomUUID()`, `setTimeout()` or `await fetch()` at the top of a module, as `unsupported` on `workerd`. The Worker does not start with such a call, and `wrangler deploy --dry-run` does not tell you. The same call in a handler gives no finding. A check that passed before can now report an error.

- [#594](https://github.com/hamedniroomand/edgefit/pull/594) [`92aa2ee`](https://github.com/hamedniroomand/edgefit/commit/92aa2ee18a182ad93fbec532e051d9e16f5b7b1c) - Report a bare read of `Deno` or `Bun` in a function of your own code as `unsupported` on every target that lacks the global, such as `Deno.env.get` in a fetch handler on Workers. Checks such as `typeof Deno !== 'undefined'`, guard clauses and `try` with a `catch` still guard it. Code in packages is checked as before. Bun now lacks a `Deno` global, and Deno and Deno Deploy lack a `Bun` global.

- [#593](https://github.com/hamedniroomand/edgefit/pull/593) [`04629cf`](https://github.com/hamedniroomand/edgefit/commit/04629cf8fac3cd387cbf2a3f77de5c8e45c9e9e4) - Report an import of `bun`, `bun:*` or `cloudflare:*` on a target that lacks the module, such as `bun:sqlite` on Workers or `cloudflare:sockets` on Bun. Before, these imports gave no finding, although the build or the load fails. A runtime check, a `try` with a `catch` or `.catch()` guards a load, except where the build fails: wrangler cannot build a `require()` or `import()` of `bun:sqlite` that only a runtime check protects. A package named `bun` in `node_modules` is now resolved on a target other than Bun.

## 0.16.12

### Patch Changes

- [#572](https://github.com/hamedniroomand/edgefit/pull/572) [`b9daae6`](https://github.com/hamedniroomand/edgefit/commit/b9daae698cf9b0520779432327ea1d5e89501380) - Report fewer findings that an import cannot reach. These no longer count as a use of a class or a function when a module loads:

  - a class with static fields or static blocks. Only the static parts run at load, and the methods wait until the class is used
  - the `Foo` of a property such as `registry.is.Foo` or `this.Foo`
  - in CommonJS, `Foo.OPEN = Foo.prototype.OPEN = 1` and `Object.defineProperties(Foo, { … })`
  - in CommonJS, `exports.name = make(run)`, when `make` only returns a function

- [#574](https://github.com/hamedniroomand/edgefit/pull/574) [`9134b93`](https://github.com/hamedniroomand/edgefit/commit/9134b9306495171e99472f4262ec70d6a6081b44) - Report fewer findings that an import cannot reach in CommonJS packages that make an instance when they load and only keep it, such as `exports.caches = new CacheStorage()` or `if (getAgent() === undefined) setAgent(new Agent())`. The constructor counts at load. The methods count with the export, or with the functions that read the instance.

- [#575](https://github.com/hamedniroomand/edgefit/pull/575) [`650d752`](https://github.com/hamedniroomand/edgefit/commit/650d752f41ef84eb58265aae2d4d8ddc916dac41) - Report fewer findings that an import cannot reach in CommonJS packages whose modules add functions to a shared object, such as `registry.handlers.open = function () { … }` or `registry.handlers.open = registry.list([{ run: () => … }])`. The functions count with the module that adds them, or with the code that reads the key. For example, `errors` and `Headers` from `undici` no longer report `node:http2.connect`.

## 0.16.11

### Patch Changes

- [#557](https://github.com/hamedniroomand/edgefit/pull/557) [`b6cdc7b`](https://github.com/hamedniroomand/edgefit/commit/b6cdc7bed1c4acf6cb7dca283160778a0ef4fa85) - Follow the order of the code for a `let` that holds an options object: after `let o = options; o = {}; o.host = 'a'`, edgefit reads the keys of `options` again, since the change is of another object. A new value in a branch, a loop, a `try` or a function keeps the object in the name. A write such as `o ??= options` or `o ||= options` now counts as giving the name the object, so a change through it after that is seen.

- [#561](https://github.com/hamedniroomand/edgefit/pull/561) [`b4ae54f`](https://github.com/hamedniroomand/edgefit/commit/b4ae54f66dac9d6e0c1145467c232ddd7fb5af93) - The note of the `async_hooks.createHook` finding on bun now says what Bun does: it calls `init` for `process.nextTick` callbacks, and no other hook. Before, it said that the hook is never called.

- [#569](https://github.com/hamedniroomand/edgefit/pull/569) [`df7a682`](https://github.com/hamedniroomand/edgefit/commit/df7a682f41066669f799e0a9e44d8308b3bea96d) - Report fewer findings that an import cannot reach in CommonJS packages. These statements no longer count as a use of what they name when a module loads:

  - a write into a class, such as `Foo.registry = new Map()` or `Foo.prototype.run = function () { … }`
  - a call that extends a class, such as `mixin(Foo.prototype, Bar.prototype)`
  - an object of modules, such as `const wrappers = { Page: require('./page.js') }`
  - `const Foo = require('./foo.js').Foo`, which now asks for `Foo` only

  For example, `import { VirtualConsole } from 'jsdom'` no longer reports `node:vm.runInContext` and `node:worker_threads.Worker`. They are listed under `JSDOM`.

- [#568](https://github.com/hamedniroomand/edgefit/pull/568) [`0e778fa`](https://github.com/hamedniroomand/edgefit/commit/0e778fa5eba79adc38c0f61942d8be03ceea09f1) - Bump the workerd data to 1.20261217.1, with compatibility date 2026-12-17, and the Bun data to 1.5.0.

  - On workerd, `fs.mkdtempDisposableSync`, `fs.promises.mkdtempDisposable`, `bytes` of `stream/consumers`, `url.URLPattern` and `url.fileURLToPathBuffer` now exist. `perf_hooks.createHistogram`, `module.wrap`, `v8.isStringOneByteRepresentation`, `util._errnoException` and `util._exceptionWithHostPort` now work. A use of them is no longer reported.
  - On Bun, `util.diff` and `resolveTlsa` of `dns` and `dns/promises` now exist, and `module.syncBuiltinESMExports` now works.
  - On Bun, `node:repl` and `node:trace_events` are no longer reported as stubs. They work on Bun 1.4.4 too, so those findings were wrong.
  - The Vercel Edge data follows Vercel's documentation of 2026-12-14. No result changes.

- [#548](https://github.com/hamedniroomand/edgefit/pull/548) [`5208d3f`](https://github.com/hamedniroomand/edgefit/commit/5208d3f44327eac9800fdab1261a218dffd6437d) - Count the `this` reads of a function that a CommonJS getter export only returns, as SWC writes each export (`_export(exports, { other: function () { return other; } })`), and as `Object.defineProperty(exports, 'other', { get })` and `exports.__defineGetter__` can. `lib.other()` that calls `this.used()` now keeps the findings of `used`.

- [#567](https://github.com/hamedniroomand/edgefit/pull/567) [`1dcda59`](https://github.com/hamedniroomand/edgefit/commit/1dcda59c286e758b2e39d8fc4a3917438c12cf05) - Read an index source map that lists its sources only in its sections, which the source map specification allows. Before, `edgefit check --built` stopped with a `TypeError` on a build output with such a map.

- [#547](https://github.com/hamedniroomand/edgefit/pull/547) [`14a079a`](https://github.com/hamedniroomand/edgefit/commit/14a079a3a86167ddd3926b6bcfb1021e9e67f323) - Report two code forms that hid a finding. A list that a method changes, as in `names.push('watch')`, is no longer read as its first strings, so `fs[name]` in a loop over it gives the `unknown` warning. A static member that a class inherits from a runtime class, as in `class Link extends URL {}` and then `Link.createObjectURL(blob)`, is checked as `URL.createObjectURL`.

- [#566](https://github.com/hamedniroomand/edgefit/pull/566) [`97884b8`](https://github.com/hamedniroomand/edgefit/commit/97884b80ef9701a30d87d68faaf1ce79bb439691) - Map the Edge functions that `vercel build` writes for Next.js 16.5 back to their sources. Since 16.5, Turbopack writes the map of a chunk as an index map, and the map Vercel writes for the function leaves those chunks out, so the findings in `next` were reported in the build output and the guarded ones failed the check. edgefit now maps those lines through the map of the chunk that Next.js leaves in `.next`. `data/unreached.json` also covers `fast-set-immediate`, which an Edge route loads since Next.js 16.5.0: it only reads `setImmediate`, `clearImmediate` and `process.nextTick` there, and calls them only where the Edge runtime never runs it.

- [#553](https://github.com/hamedniroomand/edgefit/pull/553) [`4cf4ef5`](https://github.com/hamedniroomand/edgefit/commit/4cf4ef56acc9472ff685958bac1804d0b5304e78) - Read `module.exports = { … }` by export when a value is a call or another computed value, such as `Symbol('close')` or `Object.freeze([…])`, as `exports.name = value` already was. The value counts when the module loads. This makes `undici/lib/core/util.js` and `undici/lib/core/symbols.js` traceable. A `this` read in a function inside such a value, as in `exports.a = wrap(function () { return this.b(); })`, now counts as a read of the exports, so `b` is kept.

- [#554](https://github.com/hamedniroomand/edgefit/pull/554) [`9ac8dae`](https://github.com/hamedniroomand/edgefit/commit/9ac8dae32c0c4faa8c3b0f84cab18cd4695e2149) - See a change of an options object through another name for it, such as `const o = options; o.host = 'a'`, or through a name that may hold it, such as `const o = other || options`. edgefit then reads no keys of the object, as it already did for a change through the object's own name. A destructuring into a member, such as `[options.host] = ['a']`, counts too.

- [#560](https://github.com/hamedniroomand/edgefit/pull/560) [`401e902`](https://github.com/hamedniroomand/edgefit/commit/401e9026a9cc6d156bcffeba22f531e3c3f428f2) - Report a read of a file that a package ships, such as `fs.readFileSync(path.join(__dirname, 'style.css'))` in `jsdom`, as an error on workerd and netlify-edge. The deployed code there is the bundle, which holds no other file of the package, so the read fails with `ENOENT`. The finding is `node:fs.readFileSync(<package file>)`. Bun, Deno and Deno Deploy give no finding, and on vercel-edge the finding for `node:fs` covers it.

- [#559](https://github.com/hamedniroomand/edgefit/pull/559) [`c15e5b0`](https://github.com/hamedniroomand/edgefit/commit/c15e5b0255b02dfbdd0105c3a45bf24476ac3833) - Read a list that a function of another file keeps by presence, as `available-typed-arrays` does with `typeof g[name] === 'function'`. A read of the global object with a key from such a list, as in `new g[name]()` in `which-typed-array`, is now guarded where the global is missing, instead of a `globalThis[<expression>]` warning. `edgefit package is-typed-array` passes on every target.

- [#558](https://github.com/hamedniroomand/edgefit/pull/558) [`eaca1c9`](https://github.com/hamedniroomand/edgefit/commit/eaca1c9879d84d7a589739708d11d4ffdb8d0bc6) - Read a computed key over a list of strings that another file exports as `module.exports = ['a', 'b']`, through `require`, and over a list walked with the `for-each` package, as in `forEach(list, name => globalThis[name])`. Before, each of these gave a `<expression>` warning; now each string is checked by name.

- [#549](https://github.com/hamedniroomand/edgefit/pull/549) [`d0403bd`](https://github.com/hamedniroomand/edgefit/commit/d0403bde7c801fc7708928ce3f5751b2b09ef910) - Check a CommonJS module in full when it writes the same export name twice with different values, as in `exports.X = a; exports.X(); exports.X = b;`. Before, only the last value counted, so a use of the first one at load time, such as `fs.watch` in `a`, was lost. Writing the same name again, or an inline function each time, keeps the module read by export.

- [#550](https://github.com/hamedniroomand/edgefit/pull/550) [`cc8cdf1`](https://github.com/hamedniroomand/edgefit/commit/cc8cdf1c7dd5933677237c8b79b8a56fd3614b50) - Add the newest releases to the data about code that a target never runs and modules that a package stores: `postal-mime` 4.2.2, `@supabase/realtime-js` 2.121.0, and `puppeteer-core` 26.3.0.

- [#571](https://github.com/hamedniroomand/edgefit/pull/571) [`dad30f8`](https://github.com/hamedniroomand/edgefit/commit/dad30f8cfa63210b852fd95d843442577aaa82f3) - Report a use of `window`, `document`, `HTMLAnchorElement`, `Deno` and `Bun` on `vercel-edge`, as on `workerd`. The production witness shows that Vercel middleware and edge functions both lack them. `globalThis.document.title` is now a finding when no check protects it, and so is `Deno.version` when it runs as the module loads. Code behind a check such as `typeof window !== 'undefined'` stays guarded.

- [#556](https://github.com/hamedniroomand/edgefit/pull/556) [`e52f927`](https://github.com/hamedniroomand/edgefit/commit/e52f9275435582aa102e1e83c6fa4ad49043c481) - Guard a signal handler whose event comes from a `const` list that the code only walks, as in `const signals = ['SIGINT', 'SIGTERM']; signals.forEach(signal => process.on(signal, shutdown))`. Before, the code of `shutdown` stayed a finding on Cloudflare Workers and Vercel Edge. Any other use of the name, such as `signals.push('exit')`, an argument of a call or an export, keeps the findings.

- [#552](https://github.com/hamedniroomand/edgefit/pull/552) [`d64ff5d`](https://github.com/hamedniroomand/edgefit/commit/d64ff5d0bc628622b3e85ec1af2c2d5379a030d3) - A write that may leave a global missing, as in `globalThis.fetch = undefined`, now ends the checks of that global after it. So `globalThis.fetch ??= value`, `globalThis.fetch ?? value`, `globalThis.fetch || value` and `if (!globalThis.fetch)` no longer guard their code on a target that has `fetch`, because the code runs there. A value that is a function, an object or a literal other than `null` or `undefined` keeps the guard.

## 0.16.10

### Patch Changes

- [#545](https://github.com/hamedniroomand/edgefit/pull/545) [`2c3fe89`](https://github.com/hamedniroomand/edgefit/commit/2c3fe890d2d9083baff698f4035f065a540d5d43) - Add the newest release of `next`, 16.5.3, to the data about code that a target never runs. The changes in the files that the entries name do not touch the conditions that keep that code from running on Vercel Edge.

- [#528](https://github.com/hamedniroomand/edgefit/pull/528) [`ae8d2fd`](https://github.com/hamedniroomand/edgefit/commit/ae8d2fddd2a3e3c95e0c922c267de8603bcf391e) - Add the newest releases to the data about code that a target never runs and modules that a package stores: `mongodb` 7.10.0, `@supabase/realtime-js` 2.120.0, and `puppeteer-core` 26.1.0.

## 0.16.9

### Patch Changes

- [#522](https://github.com/hamedniroomand/edgefit/pull/522) [`f1dcaf7`](https://github.com/hamedniroomand/edgefit/commit/f1dcaf76d23f6fd269c7ea7055ff867dfab862bf) - Guard the `else` branch of a chain of checks with `&&` on a target where every check holds, such as the Emscripten test for Node.js on Workers with `nodejs_compat`.

- [#525](https://github.com/hamedniroomand/edgefit/pull/525) [`3b60e80`](https://github.com/hamedniroomand/edgefit/commit/3b60e800a941232daa606f85f0fc3296451e88a0) - A local class that only checked code makes, as in `typeof window !== 'undefined' ? new BrowserMonitor() : new NoopMonitor()`, now gives the check to its constructor, instance methods and instance fields, as a local function that only checked code calls does.

- [#526](https://github.com/hamedniroomand/edgefit/pull/526) [`61a679d`](https://github.com/hamedniroomand/edgefit/commit/61a679da350d47f76b3ab846ca739420ba065834) - A helper function declaration that the file sets again, as in `isDeno = () => true`, is no longer read as a check, as a `var` is not. A test with `typeof f < 'undefined'`, `>`, `<=` or `>=` no longer counts as a test that `f` is missing before a fallback.

- [#524](https://github.com/hamedniroomand/edgefit/pull/524) [`d106a0e`](https://github.com/hamedniroomand/edgefit/commit/d106a0e8b008a0b736212b0d7af479c18969a11b) - Read the test of a `while`, `do` or `for` loop, and either side of `||` in a test, as a check, as in an `if`. `while (globalThis.Deno.core)` and `if (n || globalThis.Deno?.core.read())` no longer give a finding on a target without `Deno`.

- [#527](https://github.com/hamedniroomand/edgefit/pull/527) [`91cd932`](https://github.com/hamedniroomand/edgefit/commit/91cd932f2bc410bd899d6cd927aeaee81dfc8836) - The `EDGEFIT_DEBUG_TRACE` environment variable prints how the trace reaches the code of an export: the files that it loads, what it asks of each one, the file that first asked for all of one, and the live units. Set it to `*`, or to an export name for `edgefit package`.

## 0.16.8

### Patch Changes

- [#514](https://github.com/hamedniroomand/edgefit/pull/514) [`5730cc9`](https://github.com/hamedniroomand/edgefit/commit/5730cc91484d30b2ecbdc7e48059031abf1c443c) - Code after a call that always throws on the target, in a `try` whose `catch` does not throw again, is now guarded on that target: the `catch` takes over at the call, so the code never runs. This removes the false error that `@sentry/node`'s import hook gave on workerd for `Module.prototype._compile`, after `module.registerHooks`, which throws there.

- [#518](https://github.com/hamedniroomand/edgefit/pull/518) [`b8cf932`](https://github.com/hamedniroomand/edgefit/commit/b8cf93204d3797604100f007cd1b0285a1743eab) - A helper that returns a string behind each check, such as `getDetectedPlatform()` returning `'deno'` after `typeof Deno !== 'undefined'` in `openai` and `@anthropic-ai/sdk`, now guards a comparison of its result with that string, also through a `const` that holds the call. A `static` method of a local class that returns a check, such as `Monitor.isAvailable()`, now guards like a plain helper.

- [#519](https://github.com/hamedniroomand/edgefit/pull/519) [`aea4201`](https://github.com/hamedniroomand/edgefit/commit/aea42012ca0d1bcd0a3b822a8fff17dfbdeb7feb) - A value stored by nested polyfill stores, as in `globalThis.crypto ??= { x: (globalThis.Bun ??= value) }`, is guarded on a target that has any of the globals. Before, only the innermost store counted.

- [#517](https://github.com/hamedniroomand/edgefit/pull/517) [`b6e822b`](https://github.com/hamedniroomand/edgefit/commit/b6e822bd999fbcd985a6345db4970fc8c59e86a5) - A use of the result of `x.y?.()` that throws when the result is `undefined`, such as `const { a } = x.y?.()`, `new (x.y?.())()` or `for (const v of x.y?.())`, is now a finding, as it is without `?.`. The call alone, and a result read with `?.` or `??`, stay guarded.

- [#520](https://github.com/hamedniroomand/edgefit/pull/520) [`7463f30`](https://github.com/hamedniroomand/edgefit/commit/7463f30134b096c19116aab638203980fb8900c4) - A strict compare with `null`, such as `globalThis.Deno === null ? void 0 : globalThis.Deno.env`, no longer guards the read: `undefined === null` is false, so the read still runs when the global is missing. A minified helper that returns `!0` or `!1` after a test now guards like one that returns `true` or `false`.

- [#521](https://github.com/hamedniroomand/edgefit/pull/521) [`35f798c`](https://github.com/hamedniroomand/edgefit/commit/35f798c2e00a23409273fb873cd2aece94fbea6c) - On workerd, a call of `tls.connect` or `new tls.TLSSocket` that passes an option that fails at every date and with every flag, such as `ALPNProtocols` in undici, is now an `unsupported` error in place of a `mismatch` warning. The call always throws. An option that a flag can turn off, such as `checkServerIdentity`, stays a warning. mysql2's TLS call is listed as code that runs only when a project sets the `ssl` option, and postgres's Node socket code as code that its workerd build never runs.

- [#516](https://github.com/hamedniroomand/edgefit/pull/516) [`f5df8c3`](https://github.com/hamedniroomand/edgefit/commit/f5df8c3917c0cf1a7d0555f9405b1b7354da0ba4) - A runtime check through a `const` that holds `typeof window !== 'undefined' ? window : globalThis`, such as `typeof root.Bun !== 'undefined'`, now limits its branch to that runtime, the same as a check of an API through that `const` already guarded.

## 0.16.7

### Patch Changes

- [#512](https://github.com/hamedniroomand/edgefit/pull/512) [`cc873e0`](https://github.com/hamedniroomand/edgefit/commit/cc873e0649032d7827b0cdfcbfab2801b1db7709) - Report the `process.report.excludeNetwork` read of `better-sqlite3` 13.2.0 as guarded on Bun and Deno: its libc check returns before it reaches `process.report` there.

- [#500](https://github.com/hamedniroomand/edgefit/pull/500) [`6d56945`](https://github.com/hamedniroomand/edgefit/commit/6d56945bf18ab2f5c43f56b61b434733be9acbb9) - Add the newest releases to the data about code that a target never runs and modules that a package stores: `postal-mime` 4.2.1 and `nodemailer` 10.6.1.

- [#508](https://github.com/hamedniroomand/edgefit/pull/508) [`d1cc134`](https://github.com/hamedniroomand/edgefit/commit/d1cc134c260a962c04ee39022f8fce9b4ee6120e) - Add the newest release to the data about code that a target never runs: `next` 16.4.6.

- [#513](https://github.com/hamedniroomand/edgefit/pull/513) [`dd689a0`](https://github.com/hamedniroomand/edgefit/commit/dd689a089cf787a3ff3b8faca5ad00578ad0fda7) - Add the newest releases to the data about code that a target never runs: `mongodb` 7.9.1, `@supabase/auth-js` and `@supabase/realtime-js` 2.119.2, `got` 16.2.0, and `puppeteer-core` 25.18.1.

- [#511](https://github.com/hamedniroomand/edgefit/pull/511) [`3c76163`](https://github.com/hamedniroomand/edgefit/commit/3c76163c7559630b7133e9d454149e643866717d) - Bump the workerd data to 1.20261121.1, with compatibility date 2026-11-21. `assert.Assert`, `util.diff`, `util.convertProcessSignalToExitCode` and `util.setTraceSigInt` (also on `sys`) now exist on workerd, and `util.getSystemErrorName`, `util.getSystemErrorMessage` and `util.transferableAbortSignal` now work, so a use of them is no longer reported.

## 0.16.6

### Patch Changes

- [#491](https://github.com/hamedniroomand/edgefit/pull/491) [`7786c03`](https://github.com/hamedniroomand/edgefit/commit/7786c03c9479c3bfe490151f5802b8bbac0c62cf) - A CommonJS function with the name of a compiler helper, such as `__importStar`, could hide a use. When the function used `module`, `exports` or `eval`, as in `return module.exports`, edgefit still read the exports of the module by name. Then it did not report an export that code used through that function. edgefit now checks such a module as a whole, the same as for a function with any other name. The helpers that `tsc` and SWC write get the module as a parameter, so their result does not change.

- [#493](https://github.com/hamedniroomand/edgefit/pull/493) [`21afd9b`](https://github.com/hamedniroomand/edgefit/commit/21afd9b111340ea921b48affc34511a20b737fc2) - Two code forms hid a real finding. edgefit now reports them:

  - A `var` that holds a check, in a nested block, stayed a guard after a write outside the block, as in `{ var isDeno = …; var read = () => (isDeno ? Deno.version : 'none'); } isDeno = true;`. A write anywhere in the function of the `var`, or in the file at the top level, now ends the check.
  - A call of `WebAssembly.compile`, `WebAssembly.compileStreaming`, `WebAssembly.instantiate`, `WebAssembly.instantiateStreaming`, `fetch`, `fs.openAsBlob` or `events.once` in a `try` without `await` counted as caught. These functions give a promise, so the `catch` does not stop their error. Now only `await` in the `try` makes the call caught.

- [#492](https://github.com/hamedniroomand/edgefit/pull/492) [`87b82d9`](https://github.com/hamedniroomand/edgefit/commit/87b82d9153e80854a1e19f15b93afb46c1a47da8) - When the project root had no `tsconfig.json` and a folder above the root had one, edgefit did not read a `tsconfig.json` below the root, such as `src/tsconfig.json`. So it dropped an import that the bundler keeps because of `verbatimModuleSyntax`, `preserveValueImports` or `importsNotUsedAsValues`, and it did not report a failure when that module loads. edgefit now keeps these imports. A config above the root still does not apply. In this case, edgefit still does not read the `paths`, `baseUrl` and JSX options of a config below the root.

## 0.16.5

### Patch Changes

- [#485](https://github.com/hamedniroomand/edgefit/pull/485) [`f3dd98e`](https://github.com/hamedniroomand/edgefit/commit/f3dd98ed9cd01b9463e7d051675e881a2e5afd6e) - Add the newest releases to the data about code that a target never runs and modules that a package stores: `next` 16.4.5 and `nodemailer` 10.4.0.

- [`5ee5ec1`](https://github.com/hamedniroomand/edgefit/commit/5ee5ec1831505b07700f3e7f563333ff53dab4ec) - A file with an array, object or call that has about 120,000 or more children stopped the scan with `RangeError: Maximum call stack size exceeded`. edgefit now scans such a file.

## 0.16.4

### Patch Changes

- [#477](https://github.com/hamedniroomand/edgefit/pull/477) [`db4e5d9`](https://github.com/hamedniroomand/edgefit/commit/db4e5d96b480953089c1f7314104a6bda94a23cb) - Add `next` 16.4.3 to the data for code that a target never runs. For example, `edgefit check --built .vercel/output` on a Next.js app built with `next` 16.4.3 no longer fails on `node:process.hrtime.bigint`, `setImmediate` and `WeakRef` on vercel-edge.

- [#479](https://github.com/hamedniroomand/edgefit/pull/479) [`0892876`](https://github.com/hamedniroomand/edgefit/commit/08928763f428a8be019be7e328f2e36ac4b1a2c4) - Add the newest releases to the data about code that a target never runs and modules that a package stores: `next` 16.4.4, `postal-mime` 4.2.0, `nodemailer` 10.3.1, and `@grpc/grpc-js` 1.14.7.

## 0.16.3

### Patch Changes

- [#472](https://github.com/hamedniroomand/edgefit/pull/472) [`306e295`](https://github.com/hamedniroomand/edgefit/commit/306e295e0b46fe265824f5832c1eaf4783d3ffd2) - Data: the compatibility data now describes Bun 1.4.4. It was Bun 1.4.2. The data for workerd 1.20260929.1 and Deno 2.9.7 does not change. In the Bun data, `dns.Resolver` is now a class, as in Node. edgefit treats a class and a function as the same kind, so no result changes. `edgefit targets` shows Bun 1.4.4. The note for an older Bun version, such as "Bun 1.2.0 is older than the data (1.4.4)", names the new version.

## 0.16.2

### Patch Changes

- [#470](https://github.com/hamedniroomand/edgefit/pull/470) [`1629e8d`](https://github.com/hamedniroomand/edgefit/commit/1629e8d5cf9939c95831107c531027ac6367190f) - The code of a signal handler is now guarded on Workers and Vercel Edge when the event is a signal that no code can change, and not only a string in quotes. The event can be a `const` string, a template literal of `const` strings, the loop variable of an array that the code writes in place (its callback must not be able to change the array), or the loop variable of the list that a class method gets from its one call. An example is `register(signals) { signals.forEach(signal => process.on(signal, stop)); }` with the call `this.register(['SIGINT', 'SIGTERM'])`. Every string must start with `SIG`. Before, `edgefit package @apollo/server` reported `node:process.kill` as an error on Workers for such a handler. A list that has a name stays a finding, because other code can change it. A method with a second call, another mention of its name in the file or in another file that edgefit reads, a list that has `'exit'`, or a body that changes or passes on the list keeps its findings. A call from a file that edgefit does not read, and a call through a computed key such as `object[name](…)`, are not seen. Such a call can hide the findings of the handler when it passes an event that is not a signal. The list of a method also gives the keys of a computed read, such as `fs[name]` in a loop over the parameter. So a `node:fs[<expression>]` warning can become the error for the exact API.

## 0.16.1

### Patch Changes

- [#466](https://github.com/hamedniroomand/edgefit/pull/466) [`26ce042`](https://github.com/hamedniroomand/edgefit/commit/26ce042a35c0ac794bf53cdc06b5e0cf659f6ccd) - edgefit now reads four more compiled forms as their source, for ES2019 or older. The forms are a chain that goes on behind a call (`x.y?.z()?.w` and `x.y?.z?.()`), the minified statement `x.y ?? z()`, the flat `n != null || (_a = x.y) == null || _a.z` that a minifier writes for `n ?? x.y?.z`, and `delete x.y?.z`. The two `??` forms are read where nothing reads their value. Before, edgefit reported `Deno.core.print` as an error on a target without `Deno`, such as workerd, for `globalThis.Deno?.core.print('x')?.then(f)` and for the minified `globalThis.Deno?.core.print('x') ?? y()`. It reported `Deno` and `Deno.core` for `delete globalThis.Deno?.core`. The source forms gave no finding.

- [#455](https://github.com/hamedniroomand/edgefit/pull/455) [`2494699`](https://github.com/hamedniroomand/edgefit/commit/2494699bba94a5e5be9259ed02d19711f5e089db) - A use after a `?.` right behind a property of the global object is now guarded in more places where nothing reads the value. These places are an item of a list joined with commas, the right side of `&&`, `||` or `??`, a branch of `?:`, and a call with `await` before it. A target without that global shows no finding for them, as for a statement of its own. Before, `if (n) globalThis.Deno?.core.print('x')` was guarded. A minifier writes it as `n&&globalThis.Deno?.core.print("x")`, and edgefit reported `Deno.core.print` as an error on workerd for that form.

- [#465](https://github.com/hamedniroomand/edgefit/pull/465) [`6c3791a`](https://github.com/hamedniroomand/edgefit/commit/6c3791a52275af6a28e6721e3e596602c2218971) - edgefit scans a large bundled file much faster. The scan for import wrappers and loader objects copied a list for each mention of a name, and it searched all calls for each function. A file that repeats a name many times took quadratic time. One example is the 4 MB Sentry CLI bundle that the `@sentry/node` subpaths `./vite`, `./rollup`, `./webpack` and `./esbuild` reach. `edgefit package @sentry/node` takes about half the time. The findings do not change.

- [#462](https://github.com/hamedniroomand/edgefit/pull/462) [`4970157`](https://github.com/hamedniroomand/edgefit/commit/4970157fe8c0ac2e9f385767f71c31dfb50aa22c) - A check of an API through a `let` or a `var` that holds the global object no longer guards the code after it. A check of the runtime already read only `globalThis`, `self`, `global` and a `const` that holds one of them, and a check of an API now follows the same rule for a `let` and a `var`. Example: `let scope = globalThis;` at the top of a file, and `if (!scope.FileList) return false; return scope.FileList.prototype;` in a function, was guarded on Workers. Now edgefit reports `FileList.prototype` as an error. This also holds for a `var` that holds `typeof window !== 'undefined' ? window : globalThis`, for a `const` that copies a `let`, and for a name that holds a member of a `let`, such as `const w = g.Worker`. A `const` that holds `globalThis`, `self`, `global` or a conditional of them still guards a check of an API, also when the conditional has `window`. A store through a `const` that copies a `let`, as in `let g = globalThis; const h = g; h.fetch ??= value`, no longer counts as a polyfill store.

- [#452](https://github.com/hamedniroomand/edgefit/pull/452) [`5255b84`](https://github.com/hamedniroomand/edgefit/commit/5255b844e1280a0ef4852c35caec66e4e0217112) - edgefit now reads the minified form of `globalThis.Deno?.core.print("x");` as its source. For ES2019 or older, esbuild writes `var o;(o=globalThis.Deno)==null||o.core.print("x");` when it minifies. When this statement stands alone, a target without `Deno`, such as workerd, now shows no finding. Before, edgefit reported `Deno.core.print` as an error there. As an item of a list joined with commas, on the right side of `&&`, `||` or `??`, and in a branch of `?:`, edgefit also reads the form as its source when nothing reads its value, so the result there is the result of the source form. A strict compare alone, as in `(o=x)===null||o.y`, is not read as a chain, because it lets `undefined` through.

- [#459](https://github.com/hamedniroomand/edgefit/pull/459) [`b9dc66b`](https://github.com/hamedniroomand/edgefit/commit/b9dc66b34ae99a00e1b8103a602888bb3348c91b) - The code of a signal handler, such as `process.on('SIGTERM', () => { … })`, is no longer guarded on Netlify Edge Functions. edgefit guarded it on Workers, Netlify Edge Functions and Vercel Edge. It cannot show that the handler never runs on Netlify, because Netlify Edge Functions run Deno, and on Deno a real SIGTERM calls the handler. So a finding in the handler, such as a file write (which fails outside `/tmp`), stays a finding. A project that passed on Netlify Edge Functions can now fail because of a handler. Ignore such a finding with a reason when the handler never runs on your function. The guard stays on Workers and Vercel Edge.

- [#449](https://github.com/hamedniroomand/edgefit/pull/449) [`fef7209`](https://github.com/hamedniroomand/edgefit/commit/fef7209fe71f3118b1aea173c0e5c4301fd2e2e5) - A guard clause at the top level of a `try` block now protects the code after the `try` statement, when the `catch` has a `return`, `throw`, `break` or `continue` at its top level. `try { if (!globalThis.FileList) return false; } catch (_) { return false; } return globalThis.FileList.prototype;` gave an error for `FileList` on Workers. Now it gives none, as it did when the clause was before the `try`. The clause protects nothing after the `try` when the `catch` has no such jump, or when the `try` has a `finally` block.

- [#463](https://github.com/hamedniroomand/edgefit/pull/463) [`bd08563`](https://github.com/hamedniroomand/edgefit/commit/bd08563b258d81571fa021575b38e72fbfeb9f24) - A use after a `?.` right behind a property of the global object is now guarded in more places. These places are the operand of `void`, and the init and the update of a `for` loop. The right side of an `&&` counts too, when the `&&` goes into a check, as in `if (n && globalThis.Deno?.core.read())`. A target without that global shows no finding for them, as for a statement of its own. Before, edgefit reported `Deno.core.read` as an error on workerd for `void globalThis.Deno?.core.read()` and for `if (n && globalThis.Deno?.core.read()) h()`. A minifier writes the second form as `n&&globalThis.Deno?.core.read()&&h()`.

## 0.16.0

### Minor Changes

- [#420](https://github.com/hamedniroomand/edgefit/pull/420) [`0376c35`](https://github.com/hamedniroomand/edgefit/commit/0376c352c8b2a2864a424e99bd6da391a232ef0d) - `edgefit package` now lists a subpath that it does not check. The text report prints a `skipped` line for it. The JSON result has a new `skipped` list. edgefit skips a subpath when it maps only to files that are not script files. For example, `socket.io-client` exports the sourcemap `./dist/socket.io.js.map`. Before, that subpath had the status `error` on every runtime, with the message `No load`.

### Patch Changes

- [#439](https://github.com/hamedniroomand/edgefit/pull/439) [`cdec3e6`](https://github.com/hamedniroomand/edgefit/commit/cdec3e6e9e0de9af48c63d451a43370737639110) - A read of a global that the target lacks, by its bare name, is now a finding when the read runs as the module loads. This holds for `window`, `document`, `HTMLAnchorElement`, `Deno` and `Bun` on Workers, and for `document`, `HTMLAnchorElement` and `Bun` on Netlify Edge Functions. `if (!document) throw new Error('needs a browser')` and `document.implementation.createDocument(null, null, null)` at the top of a module are errors there. Before, a bare `document` gave no finding, and `!document`, `if (document)` and `document?.x` counted as checks. Now only `typeof document` is a check for these globals. A read in a function, a branch, a loop body, a `try` statement or a `switch` case is still not reported.

- [#433](https://github.com/hamedniroomand/edgefit/pull/433) [`829f7ac`](https://github.com/hamedniroomand/edgefit/commit/829f7ac335c6333bff1dd3b55e889d9492f695a9) - A computed read of the global object that a function only returns, as in `return globalThis[name]`, is no longer an `unknown` finding. Before, `edgefit package @clerk/backend` reported it for `./webhooks` on workerd, bun and deno. A read that the function uses in any other way, such as a call or a `new`, is still reported. edgefit does not follow the returned value into the code that calls the function.

- [#432](https://github.com/hamedniroomand/edgefit/pull/432) [`1dc5ad1`](https://github.com/hamedniroomand/edgefit/commit/1dc5ad1ea5444b866b0c01afebd0f2987fd2ef6c) - `edgefit check` and `edgefit package` no longer report `require(<expression>)` or `import(<expression>)` as `unknown` when a `try` block catches the call and the module name is a conditional expression of strings, such as `flag ? 'hono/bun' : 'hono/deno'`. A `const` can hold the expression. The `import()` must follow `await`. A branch with `undefined`, `null` or `void 0` loads nothing. `edgefit` reads one `require` or `import` for each string, so a Node.js module that a string names is reported by name, and a test such as `typeof Deno !== 'undefined'` limits its branch to that runtime. A call that nothing catches is reported as before: `unknown`, and an error on Vercel Edge. This removes the warning for the Hono lookup in `@sentry/server-utils`, which `@sentry/cloudflare` and `@sentry/node` use.

- [#447](https://github.com/hamedniroomand/edgefit/pull/447) [`2552127`](https://github.com/hamedniroomand/edgefit/commit/25521271f316cac9643e2dcd16003d7c3d5bf5cd) - A read of a DOM global that the target lacks is now a finding when the code reads its plain name as the module loads. `new DOMParser()` or `Node.ELEMENT_NODE` at the top of a module is an error. There are about 640 names, such as `DOMParser`, `Node` and `XMLSerializer`. Each target has its own list of the names that it has: `localStorage.getItem('key')` is an error on Workers, Bun and Vercel Edge, but not on Deno or Netlify Edge Functions. Before, only a few names had this rule, and only on Workers and Netlify Edge Functions. Now `typeof window` and `typeof document` also guard the code behind them on Bun, Deno, Deno Deploy and Vercel Edge. A read in a function, a branch or a `typeof` check, and a read through `globalThis`, is not reported. A check such as `typeof AudioContext === 'undefined'` now guards the code after it on a target that lacks `AudioContext`. So `edgefit package firebase` no longer reports `URL.createObjectURL` for `./ai` on Workers.

- [#440](https://github.com/hamedniroomand/edgefit/pull/440) [`5ea18b2`](https://github.com/hamedniroomand/edgefit/commit/5ea18b239744905b78ef482269cf8b03b132ab4b) - A use after a `?.` right behind a property of the global object is now guarded, as in `globalThis.Deno?.env.toObject()`. A target without that global shows no finding when the value of the chain goes into a check, an operand of `||` or `??`, or a statement of its own. Before, `edgefit package better-auth` reported `Deno.env.toObject` as an error on workerd for 45 of its 57 subpaths.

- [#438](https://github.com/hamedniroomand/edgefit/pull/438) [`e10e1af`](https://github.com/hamedniroomand/edgefit/commit/e10e1afc843c5690db52e9f8825f66398f17d517) - A function that a call such as `page.evaluate(() => …)` sends to a browser page runs in the page, not on the runtime that makes the call. edgefit now guards every usage in that function. This covers a function expression or an arrow function that is the first argument of a call of a method named `evaluate`, `evaluateHandle` or `evaluateOnNewDocument`. Before, the APIs that the function uses were findings, including errors such as `child_process.spawn` on Workers and the `unknown` warning for a computed read such as `globalThis[name]`. The report lists them as guarded usages, and `--verbose` shows them. The call itself, its other arguments and a function that the call names stay findings.

- [#442](https://github.com/hamedniroomand/edgefit/pull/442) [`5aae846`](https://github.com/hamedniroomand/edgefit/commit/5aae84660777738faac152915a333ca6f3f87a5c) - List `addPageBinding` of `puppeteer-core` 25.16.0 as code that only runs in the browser page. `ExecutionContext#evaluate` sends the function to the page, and `pageBindingInitString` gives the page a string of it. No code of the package calls it on the target. The report lists its computed reads `globalThis[<expression>]` as guarded usages, and `--verbose` shows them. Together with the guard for page functions, `edgefit check` on a project that imports `puppeteer-core` or `puppeteer` shows no `globalThis[<expression>]` warning on workerd, Bun, Deno, Deno Deploy and Netlify Edge.

- [#437](https://github.com/hamedniroomand/edgefit/pull/437) [`462a717`](https://github.com/hamedniroomand/edgefit/commit/462a7175080097f8c69265316a032033bdf810af) - A check on the global object now works through a `const` that holds it, such as `g` in `const g = globalThis; if (typeof g.Bun !== 'undefined')`. The check limits its branch to that runtime, as `globalThis.Bun` does. Before, `edgefit` reported code that only another runtime runs. This covers the runtime checks and the checks for a global, such as `!g.FileList`. A call of `Function(code)` or `WebAssembly.instantiate(bytes)` through such a `const` is also reported on the targets that report it, such as `vercel-edge`. A `let`, a `var`, a parameter and `window` are not read as the global object.

- [#431](https://github.com/hamedniroomand/edgefit/pull/431) [`a871a03`](https://github.com/hamedniroomand/edgefit/commit/a871a031e0e3bd26581ddcc841fe7dc412dc4ea4) - The code in a signal handler is now a guarded usage on Workers, Netlify Edge Functions and Vercel Edge, where no signal arrives. A handler is the function in `process.on`, `process.once` or `process.addListener` with an event such as `'SIGTERM'`. It can also be a local function that only these calls and `process.off` or `process.removeListener` use. Before, `process.kill(process.pid, 'SIGTERM')` in a `SIGTERM` handler was an error on Workers. Now the report lists it as a guarded usage. On Vercel Edge, `process.on` itself stays an error. The findings stay on Bun, Deno and Deno Deploy.

- [#412](https://github.com/hamedniroomand/edgefit/pull/412) [`e4dc4b5`](https://github.com/hamedniroomand/edgefit/commit/e4dc4b52757aa2e8771efe51bb21753e6f744ab8) - `edgefit check` now gives a clean result for a Cloudflare Pages project whose output folder holds static files only. Before, it failed with `No entry point to scan.` and exit code 2. Now it ends with exit code 0 and a note that there is no server code to check on workerd. The report shows `no server code`, and the JSON `entries` list is empty. The output folder has no `_worker.js`, and the project has no `functions/` folder. The Nitro marker (`nitro.json`) is missing or names a static preset. When the marker names a server preset and the folder has no worker, the advice now shows the build date of the marker, so you can see an old build.

## 0.15.6

### Patch Changes

- [#402](https://github.com/hamedniroomand/edgefit/pull/402) [`9c18875`](https://github.com/hamedniroomand/edgefit/commit/9c188752cc6a5df7f712546d0e6385eb75269138) - `edgefit check` no longer takes a destructured name as an option that your code sets. A line such as `const { http2 } = env` or `function f({ http2 }) {}` only reads the name. Before, such a line made a guarded finding an ordinary finding, for example `node:tls.connect` of `got` on workerd, although the project never passed `http2: true`. Now that finding stays guarded.

- [#382](https://github.com/hamedniroomand/edgefit/pull/382) [`d74d027`](https://github.com/hamedniroomand/edgefit/commit/d74d027d78efdc87481ba5708861574841d64b85) - List the content type check of the `@grpc/grpc-js` server as code that a gRPC client on `deno` never runs. It runs only when a project starts a gRPC server. The Firestore client is a gRPC client. `firebase-admin/firestore` no longer fails on `node:http2.constants.HTTP_STATUS_UNSUPPORTED_MEDIA_TYPE` on Deno.

- [#406](https://github.com/hamedniroomand/edgefit/pull/406) [`1d21923`](https://github.com/hamedniroomand/edgefit/commit/1d21923abf42475abc7e492ef644c20f2158673a) - `edgefit check` reads a nested option when the data of edgefit names its path. A project that passes `{ auth: { lock: navigatorLock } }` or `{ realtime: { worker: true } }` to `createClient` of `@supabase/supabase-js` now gets the findings of `@supabase/auth-js` and `@supabase/realtime-js`, such as `navigator.locks.request` on workerd and Bun and `URL.createObjectURL` on workerd. A project that sets neither option shows no finding, as before.

- [#396](https://github.com/hamedniroomand/edgefit/pull/396) [`221a002`](https://github.com/hamedniroomand/edgefit/commit/221a0029b851e545fc1d0ed0b50d9ab2d35ad250) - `edgefit package <directory>` no longer runs the `prepare` script of the package. npm 10, the version of Node 22, runs that script in `npm pack` although edgefit passes `--ignore-scripts`. edgefit now packs a copy of the directory without that script, so build the package before you check it.

- [#405](https://github.com/hamedniroomand/edgefit/pull/405) [`52692b9`](https://github.com/hamedniroomand/edgefit/commit/52692b92833365ec5ff850f7e650bfed3cfea6d3) - Add `postal-mime` 4.1.4 to the data for code that a target never runs. A project that imports `postal-mime` 4.1.4 no longer gets a warning for `FileReader` on workerd and Bun, and `edgefit package postal-mime` no longer names `FileReader` as a worst export.

- [#398](https://github.com/hamedniroomand/edgefit/pull/398) [`01e43af`](https://github.com/hamedniroomand/edgefit/commit/01e43af2b0c5a7a0ec1f8233deccf9e219d4e686) - Report a finding for a package in the list of code that a target does not run when the project sets the option that makes that code run. For example, `edgefit check` now reports `node:tls.connect` of `got` on workerd when the project passes `http2: true`, and `node:child_process.spawn` of `nodemailer` when it passes `sendmail: true`. The option must be a direct property in a file of your own code. A property inside another object does not count, unless the entry names its path, and a check of build output does not count.

- [#387](https://github.com/hamedniroomand/edgefit/pull/387) [`f05eef6`](https://github.com/hamedniroomand/edgefit/commit/f05eef64b34c2f6951109291ee09d95437858ba1) - Hide the `node:tls.connect` warning of `got` 16.1.0 on workerd in a project that does not set `http2`. `got` reaches it only when a project sets the `http2` option, which is off by default. `edgefit package got` now shows ✓ on workerd.

- [#390](https://github.com/hamedniroomand/edgefit/pull/390) [`cb44bab`](https://github.com/hamedniroomand/edgefit/commit/cb44bab29566597d90d75703ee20f109b03210c2) - List the CommonJS sendmail transport of `nodemailer` 10.0.13 to 10.2.0 as code that runs only with the `sendmail` option, as the ES module transport already is. `edgefit check` on a project that calls `require('nodemailer')` and does not set `sendmail` no longer shows `node:child_process.spawn` as an error on workerd.

- [#403](https://github.com/hamedniroomand/edgefit/pull/403) [`7b3d75a`](https://github.com/hamedniroomand/edgefit/commit/7b3d75ae61470b9ccda2db14aa0cb2c9e4f295e4) - Add the newest releases to the data about code that a target never runs and modules that a package stores: `nodemailer` 10.2.1.

- [#384](https://github.com/hamedniroomand/edgefit/pull/384) [`aab4e4d`](https://github.com/hamedniroomand/edgefit/commit/aab4e4dbd502655d3d265e01f0a517ac7abc2b3f) - Add the newest releases to the data for code that a target never runs: `nodemailer` 10.1.2 to 10.2.0, `@supabase/auth-js` and `@supabase/realtime-js` 2.118.0, `next` 16.4.2, and `postal-mime` 4.0.7 to 4.1.3. For example, `edgefit package nodemailer` no longer fails on `node:child_process.spawn` on workerd, and `edgefit package @supabase/supabase-js` no longer fails on workerd and Bun.

## 0.15.5

### Patch Changes

- [#368](https://github.com/hamedniroomand/edgefit/pull/368) [`0dc1564`](https://github.com/hamedniroomand/edgefit/commit/0dc156426e95f772839c922193c1bc27ebef0471) - A default import of a CommonJS module that sets `__esModule` now uses all of the module when the importing file is in node mode. Node.js and esbuild give all of `module.exports` as the default export in this mode. Before, edgefit used only the `default` export, so it could lose findings. A file is in node mode when it is `.mjs` or `.mts`. A file is also in node mode when it is not `.cjs` or `.cts` and its nearest `package.json` has `"type": "module"`, or when that `package.json` cannot be read. This also applies to `export { default } from` and to `import()`. `edgefit package` checks each entry in node mode, so a finding that only some exports of such a module reach is now also listed under `default`. An `__esModule` mark now counts only when it is on the object that the module exports at the end. A mark set before a later `module.exports = …` no longer counts.

- [#369](https://github.com/hamedniroomand/edgefit/pull/369) [`59ad99f`](https://github.com/hamedniroomand/edgefit/commit/59ad99f097f82a27fb52778bc8739e3e68b1581d) - The entry that edgefit reads from a start command is no longer the value of a flag. In `bun --preload ./setup.ts src/index.ts`, the entry is now `src/index.ts`, not `setup.ts`. The same applies to the other flags that take a value in the next word, such as `--require` and `--env-file` for Bun, and `--config` and `--import-map` for Deno.

- [#372](https://github.com/hamedniroomand/edgefit/pull/372) [`17fac49`](https://github.com/hamedniroomand/edgefit/commit/17fac49b7434b307badcf0945b8369f83164166e) - A tsconfig `extends` with a package name, such as `"extends": "@tsconfig/strictest/tsconfig.json"`, or with an absolute path is now followed. Before, edgefit did not read a `verbatimModuleSyntax` that such a base config sets. So it dropped an import that the bundler keeps, and it did not report a failure when that module loads. A package or file that is not there, or that the `exports` of the package do not list, still gives no base config. Any other error when edgefit resolves the name now stops the run. The `tsconfig` field of the package.json is not read. A base config from a package or an absolute path can only make edgefit keep more imports, never fewer than the relative bases keep.

- [#371](https://github.com/hamedniroomand/edgefit/pull/371) [`7fa34d3`](https://github.com/hamedniroomand/edgefit/commit/7fa34d31442d35ec7ca564379dc1c882d5fd1ca6) - Report `worker_threads.locks` on Bun, which does not exist there. On Deno, report `test.run`, which does not run tests, `worker_threads.parentPort.emit` and `removeAllListeners`, which throw, and `v8.startCpuProfile` and `worker_threads.parentPort.close`, `dispatchEvent`, `hasRef` and `start`, which do not exist. Before, a use of these members gave no finding, because the data marked the whole module as supported. On Deno, a `node:worker_threads` module object or its `parentPort` that is passed on as a value now also gives an `unknown` warning.

## 0.15.4

### Patch Changes

- [#362](https://github.com/hamedniroomand/edgefit/pull/362) [`b98f022`](https://github.com/hamedniroomand/edgefit/commit/b98f02250d411db895be3a042cc1a032ab87757e) - A check that another file exports in a `const` now guards the code that imports it, like a `const` in the same file. For example, `export const isDeno = typeof globalThis.Deno !== 'undefined'` in one file, and `isDeno ? globalThis.Deno.version : null` after `import { isDeno } from './runtime.js'` in another, no longer give a false finding on Workers. The other file must export the `const` with `export const`, `export { name }` or `export { name as other }`. The importing file must import it by name, as in `import { name }` or `import { name as other }`. A file between them can pass it on with `export { name } from` or with an import that it exports again. A `let`, a `var`, a default import, a namespace import, `export *`, `require` and a function are not followed. In build output (`--built`, or an entry below a `nitro.json`), edgefit does not follow such a `const` to another file.

- [#363](https://github.com/hamedniroomand/edgefit/pull/363) [`4e0980a`](https://github.com/hamedniroomand/edgefit/commit/4e0980a6a5c6b1dfab9df43c5fb5ba97544452e8) - `'k' in x.y` and `'k' in x?.y` now count as a use of `x.y`, so edgefit reports `x.y` when the target lacks it. They are still a check for `x.y.k`. `'X' in globalThis` is still only a check. A use of an API that the data does not cover, outside a check, is now an `unknown` warning also when the code uses a member of it after a check. The module itself, such as its import, is still not reported then.

- [#356](https://github.com/hamedniroomand/edgefit/pull/356) [`5425324`](https://github.com/hamedniroomand/edgefit/commit/5425324d4759447eb950ce2bfb6c8a8ce5b4cb57) - A minified `typeof` check now works like its long form. A minifier writes `typeof x === 'undefined'` as `typeof x > "u"`, and `typeof x !== 'undefined'` as `typeof x < "u"`. Before, edgefit did not read these forms as checks. Code behind them gave false findings, for example `typeof globalThis.Deno > "u" ? 0 : globalThis.Deno.version` on Workers. edgefit reads both orders, as in `"u" < typeof x`.

- [#367](https://github.com/hamedniroomand/edgefit/pull/367) [`349a06b`](https://github.com/hamedniroomand/edgefit/commit/349a06be56d0616c41c37e8822028ac8c4710a03) - An import of these modules no longer gives an `unknown` warning. On Cloudflare Workers: `node:cluster`, `domain`, `inspector`, `punycode`, `repl`, `tty`, `v8`, `vm`, `wasi` and `worker_threads`. On Bun: `node:cluster`, `domain`, `inspector`, `v8` and `wasi`. A run on workerd 1.20260929.1 with `nodejs_compat` and on Bun 1.4.2 showed that they load. The data does not measure the members. A member that no other entry covers stays `unknown`.

## 0.15.3

### Patch Changes

- [#343](https://github.com/hamedniroomand/edgefit/pull/343) [`af608e7`](https://github.com/hamedniroomand/edgefit/commit/af608e7cdedca6cca2f60a1928b3706a2d04f849) - Read the exports of a CommonJS module that writes them in two statements or in a chain. These forms are read:

  - `module.exports.key = …` after `module.exports = name` (a function or class that the module declares and nothing else names), `= function …` or `= class …` (a class without code that runs on load). When any export of the module is used, the value and all of these exports count, because the value can reach them through `this`.
  - `module.exports = exports = …` and `exports = module.exports = …`.
  - `local = exports.name = function …` or `= class …` (a class without code that runs on load), with or without `const`, `let` or `var`.

  These forms are not read when the module can reach its own exports through `arguments`, `caller`, `require` in any way other than a call with a string literal (such as `require(__filename)` or `require.cache`), `import()` of a value, or a load of `module` or `node:module`. The chain and the `local =` forms are also not read when the module uses `this`.

  Before, edgefit counted the whole module for these forms. Files in `undici` and `jsdom` use some of them. Other mixes of writes, such as `exports.name = …` after `module.exports = …`, still count the whole module.

- [#347](https://github.com/hamedniroomand/edgefit/pull/347) [`53b234c`](https://github.com/hamedniroomand/edgefit/commit/53b234c8b581b1dd8aed9239f3963fc3179a814b) - A CommonJS export that uses another export through `this` now keeps that export. Before, `exports.used = local` with `exports.other = function () { return this.used(); }` lost the use of `used`. So did `this['used']()`. Then the findings for `used` were lost when the project called `lib.other()`.

  `this.name` at the top level, or in an exported function, uses the export `name`. An exported function is the value of `exports.name = function …`, the function of a getter, a method of `module.exports = { … }`, or a function that `exports.name = name` names. A prototype method, a helper that the module does not export, and a function that a getter returns do not count. Any other use of `this` there, such as `const self = this`, keeps every export. A test of `this` itself, such as the `this &&` in the helpers that tsc writes, keeps no export. `this` as the first argument of `__awaiter` or `__generator`, which tsc writes for an async function, or of `name.apply(this, …)` or `name.call(this, …)`, which Babel and SWC write, keeps no export either.

- [#348](https://github.com/hamedniroomand/edgefit/pull/348) [`e04c9a8`](https://github.com/hamedniroomand/edgefit/commit/e04c9a80ef98f9705a2e4eb3cadf978fef037855) - A member that the Node data does not list, below an API that the target lacks or has with another type, now gets the finding of that API, unless the Web API data lists the member or an API above it. For example, `navigator.locks.zzzq()` on workerd is now `unsupported`, because `navigator.locks` does not exist there. Before, edgefit gave no finding for it. The detail line says `is below an API that does not exist on the target`. A member below a leaf of the Node data, or below its depth limit, already got the result of the API above it. Its detail line now also starts with `is below an API that`. Below an API that the target has, the Node data still gives no finding for such a member.

- [#349](https://github.com/hamedniroomand/edgefit/pull/349) [`b7454cd`](https://github.com/hamedniroomand/edgefit/commit/b7454cdbccfea4263afca66e05520cbb732efaf9) - A statement that only reads a member of a compiled chain on a plain name, or calls it directly, is now a use. For example, `(BroadcastChannel == null ? void 0 : BroadcastChannel.prototype).x;` throws when `BroadcastChannel` is missing, the same as `(BroadcastChannel?.prototype).x;`. Before, edgefit read the compare as a guard of the whole statement. A statement that is a list of such reads joined with commas, as minified code writes it, counts too. A read in a declaration, a `return`, an argument or a test, a call through `.call` or `.apply`, and every other form on a plain name keep their result.

## 0.15.2

### Patch Changes

- [#331](https://github.com/hamedniroomand/edgefit/pull/331) [`79383cb`](https://github.com/hamedniroomand/edgefit/commit/79383cb1561f113947c833345dad3df8b7349cda) - A module whose function, block, loop or `catch` declares its own `exports`, such as `constructor (client, socket, { exports })` in undici, does not count as a whole only because of that name. A mention of `exports` inside that scope is a local variable. A mention outside it counts as before. This applies only to `exports`: a local `module` is not treated as a local variable.

- [#338](https://github.com/hamedniroomand/edgefit/pull/338) [`dcaf2b7`](https://github.com/hamedniroomand/edgefit/commit/dcaf2b7842679330a64e75b1a883c8c1be5d61ba) - A `?.` or `??` that a compiler wrote for ES2019 or older now gives the same findings as the source. TypeScript, Babel and esbuild write `x.y?.z` as `(_a = x.y) == null ? void 0 : _a.z` or `(_a = x.y) === null || _a === void 0 ? void 0 : _a.z`, `x.y ?? z` as `(_a = x.y) != null ? _a : z`, and a minified `if (x.y?.z)` as `(_a = x.y) != null && _a.z`. edgefit read `x.y` in these forms as a plain use, so a global that the runtime lacks, such as `Deno` on Workers, was a finding where `globalThis.Deno?.cwd` gives none.

- [#337](https://github.com/hamedniroomand/edgefit/pull/337) [`e83a0fb`](https://github.com/hamedniroomand/edgefit/commit/e83a0fbc231bd2c996ccbbd749c0644f09a52ba2) - A read with `?.` is now a use in these places, because each one throws for `undefined`: `new (x?.y)()`, `class extends (x?.y)`, a tag, the right side of `instanceof`, destructuring and a destructured default, a spread into an array or a call, `for…of` and `yield*`. Before, edgefit read `?.` there as a check, so `new (globalThis.Deno?.Command)()` gave no finding on Workers, although it throws. A destructured default such as `const { b: { a } = x.y } = o` can now also give an `unknown` warning for `x.y`, as a destructured parameter default already did.

- [#339](https://github.com/hamedniroomand/edgefit/pull/339) [`d1274eb`](https://github.com/hamedniroomand/edgefit/commit/d1274ebd0e34c4d7e47a0453fb63a4b3e18b0563) - edgefit no longer reports `g.document.body` as the global `document.body` after `let g = globalThis; g = {}`. The alias of the global object now ends when a statement directly in its scope writes a plain value to it, and all other code in that scope only reads members of `g`. At the top level of a file, this applies only in a file with an `export default` of a value, an exported value or `export *`. Code outside a script can write its top-level names, and a compiler can remove an import or an export of names that holds only types. A plain value is one of these:

  - a literal, but not a regular expression
  - a template
  - an object literal with plain keys, whose values are such literals or templates

  The alias stays in these cases:

  - The value is not a plain value, for example an array, a nested object or `{} as any`.
  - Code uses `g` in another way, such as a second write, a call argument, a spread or `typeof`.
  - Code reads `g` with a computed key that is not a fixed string, or with a key such as `constructor` or `__proto__` that reaches the prototype.
  - The scope uses `eval` or `with`.
  - The write is not directly in the scope that declares `g`.
  - A function declaration comes after the write in the same scope.
  - The name is a parameter, a top-level `var`, an exported name, or a top-level name of any other file.

- [#334](https://github.com/hamedniroomand/edgefit/pull/334) [`1b881e5`](https://github.com/hamedniroomand/edgefit/commit/1b881e5b4771dbecae09f241dc50b32c24070a08) - A write through a TypeScript wrapper, as in `(a as any) = value`, `a! = value`, `(a)! = value`, `(a as any)++` or `for ((a as any) of list)`, now ends a check on `a`. Before, edgefit did not see such a write. A `let` or `var` that holds a check was still followed, and a test such as `if (a.watch)` still guarded the code after the write, so a finding could be hidden.

- [#328](https://github.com/hamedniroomand/edgefit/pull/328) [`3435b2f`](https://github.com/hamedniroomand/edgefit/commit/3435b2f1986c3c1875a55ea992597a78122ffb02) - A finding now lists each of its other locations once. In built output, several uses can map to one place (line and column) in the source, and `otherLocations` in the JSON output held that location again, once for each copy. The text report counted these copies in `(+N more)` and in the count for each API.

## 0.15.1

### Patch Changes

- [#324](https://github.com/hamedniroomand/edgefit/pull/324) [`7d25829`](https://github.com/hamedniroomand/edgefit/commit/7d258298d617355ec308dbe9b6c113739cc51562) - Follow a helper that tests a check in one `if` and returns `true` or `false`, such as `function isDeno() { if ('Deno' in globalThis) { return true; } return false; }`. The two returns must have different values. A helper that returns `false` when the test passes holds the opposite check. A helper with an `else` is followed too.

- [#321](https://github.com/hamedniroomand/edgefit/pull/321) [`5eacfd4`](https://github.com/hamedniroomand/edgefit/commit/5eacfd49a04ea1733a6b218588928e49b74cd8bb) - In built output, edgefit now lists the module that Turbopack writes for a Node.js built-in (`t.exports = e.x("node:…", () => require(…))`) under `build output`. Before this change, edgefit mapped it through the sourcemap, and the sourcemap can give it the file of the code before it. With `next` 16.4.0, a warning about `node:async_hooks` or `node:buffer` in an Edge route showed as a warning about `next`, at a line that does not use the module. Your own loads of a Node.js module through `e.x(…)` stay at your file.

## 0.15.0

### Minor Changes

- [#295](https://github.com/hamedniroomand/edgefit/pull/295) [`77368e0`](https://github.com/hamedniroomand/edgefit/commit/77368e03977532baa8376ac94f85b885b976c51e) - An override can now name the options that make a call fail. An option is a key, a key with a literal value, or a key that fails only while a workerd compatibility flag is on. A call of such an API is a finding only when it passes one of those options in an object literal, or in a local variable that holds one. A call whose options edgefit cannot read gets no finding. The limitations page lists these calls.

### Patch Changes

- [#289](https://github.com/hamedniroomand/edgefit/pull/289) [`b3c34dd`](https://github.com/hamedniroomand/edgefit/commit/b3c34dd6e566276baf0f8dfa03acb09fb1528f20) - Stop naming a package after a dot folder such as `.cache` in a build's `node_modules`. The code in such a folder is now reported as build output.

- [#312](https://github.com/hamedniroomand/edgefit/pull/312) [`1c8d730`](https://github.com/hamedniroomand/edgefit/commit/1c8d7306e732ea605ca55f813a36ad50f4ae3ded) - A CommonJS module can set `exports.__esModule` or call `Object.defineProperty(exports, '__esModule', …)` to show that it was compiled from ES modules. edgefit now accepts only a value that it can find without running code and that is true, such as `true`, `1`, `'yes'` or `!0`, or `{ value: <such a value> }`. A value such as `false`, `0`, a name or a getter no longer counts. A default import of such a module now uses every export, the same as for a module without the mark. Before this change, any value counted, and a default import used only `exports.default`, which such a module usually does not set.

- [#309](https://github.com/hamedniroomand/edgefit/pull/309) [`eba2791`](https://github.com/hamedniroomand/edgefit/commit/eba27910e71ae7e1f857e7d21e09b0a57015d9ef) - A check of `NaN` or `undefined`, by its bare name or through the global object, no longer guards code that runs when the check sees the value as missing. These globals exist, but `NaN` is falsy, and `undefined` is also nullish and has the type `undefined`. So the value of `globalThis.NaN ||= value`, and the code in `if (!globalThis.NaN)`, are now checked. This holds for `||`, `??`, `?:`, `&&`, `else` and a guard clause too. `globalThis.NaN ??= value`, `globalThis.NaN ?? value` and `typeof globalThis.NaN === 'undefined'` stay guarded.

- [#298](https://github.com/hamedniroomand/edgefit/pull/298) [`4180dd7`](https://github.com/hamedniroomand/edgefit/commit/4180dd70d8ab3343c9eda6c96e08fbe5809fc6a5) - A check now also covers a function in the same file when only checked code uses the function. Pinia uses this pattern with `typeof window`. The function gets no checks when the file exports it, sets its name again or calls `eval`. A function that only another function calls gets no checks.

  The `workerd` data now says that `window`, `document`, `HTMLAnchorElement`, `Deno` and `Bun` are missing. The `netlify-edge` data says that `document`, `HTMLAnchorElement` and `Bun` are missing. So code behind `typeof window !== 'undefined'` is guarded on Workers. Pinia's `URL.createObjectURL` and `URL.revokeObjectURL` errors are gone on Workers.

  Some uses of a missing global through the global object do not fail, so they are guarded: a test, `Boolean(globalThis.X)`, a comparison and the value of a `const`. Every other use, such as a call, `new` or a member, is a finding. edgefit does not report a browser global that the code uses by its bare name, such as `document.title`.

- [#299](https://github.com/hamedniroomand/edgefit/pull/299) [`f3a9df2`](https://github.com/hamedniroomand/edgefit/commit/f3a9df27c5000d5470b4cbfea341d511b46a1a2a) - Change how an option before a spread counts. A spread of a known object literal removes only the keys that it holds, and only when it may give `undefined` for them, as in `...(check && { checkServerIdentity })`. Any other spread after an option removes it, except a spread of a known falsy value such as `...null`, which adds and removes no keys. A spread with a known falsy condition spreads no keys, and a spread with a known truthy condition always spreads. `Object.assign`, `Object.defineProperty` and similar calls on the object now stop edgefit from reading its keys.

- [#309](https://github.com/hamedniroomand/edgefit/pull/309) [`eba2791`](https://github.com/hamedniroomand/edgefit/commit/eba27910e71ae7e1f857e7d21e09b0a57015d9ef) - A computed read such as `obj[key]` no longer gives an `unknown` finding when the only problems below `obj` are APIs that fail only for some options, or APIs that the generated data lists as missing or as a different type but the curated data marks as supported. For example, `globalThis.ReadableStream[key]` on workerd and bun, `globalThis.caches[key]` on deno and netlify-edge, and `http2.constants[key]` on netlify-edge.

- [#300](https://github.com/hamedniroomand/edgefit/pull/300) [`eb5a053`](https://github.com/hamedniroomand/edgefit/commit/eb5a053e6b3bd6659f51be0af503f8607f060832) - The value of a polyfill store such as `globalThis.fetch ??= value` does not run on a target that has the global and whose data marks it as supported. Each API and native addon in the value is now guarded on that target, also in a local function that only the store names. Before, only a module that the store keeps was guarded. A store to `globalThis.process` with `??=`, `||=` or an assignment after a check now counts too. A check for `process`, such as `typeof process` or `globalThis.process`, now uses the same data as a read of `process`. So on Workers with `nodejs_compat` off, the check says that `process` is missing. A store through a `let` or `var` alias of the global object, such as `let g = globalThis`, no longer counts. The right side of `a ?? b` now gets the same checks as the right side of `a || b`.

- [#310](https://github.com/hamedniroomand/edgefit/pull/310) [`4b6ae92`](https://github.com/hamedniroomand/edgefit/commit/4b6ae9250ab4ef6ec052c4c8d2e68364c3264c14) - Add the newest releases to the data for code that a target never runs. The new releases are `nodemailer` 10.0.16 to 10.1.1, `@supabase/auth-js` and `@supabase/realtime-js` 2.117.3, `next` 16.4.0 and 16.4.1, and `postal-mime` 4.0.5 and 4.0.6. In these releases, the listed APIs in the listed files are guarded on the listed targets, as in the earlier releases. For example, `nodemailer` no longer fails on `node:child_process` on workerd.

- [#295](https://github.com/hamedniroomand/edgefit/pull/295) [`77368e0`](https://github.com/hamedniroomand/edgefit/commit/77368e03977532baa8376ac94f85b885b976c51e) - Report `node:tls.connect` and `node:tls.TLSSocket` on workerd as `mismatch` when a call passes an option that workerd rejects. Examples are `ALPNProtocols` and `rejectUnauthorized: false`. `undici` passes `ALPNProtocols` on each HTTPS request. A call that passes none of these options gets no finding. For `checkServerIdentity`, the finding follows your compatibility date and flags. Report `node:tls.getCiphers` as `unsupported` on workerd, because it throws.

## 0.14.0

### Minor Changes

- [#286](https://github.com/hamedniroomand/edgefit/pull/286) [`f05307b`](https://github.com/hamedniroomand/edgefit/commit/f05307b6bd6c04d36b37f5a5c7389dbf277ab53a) - Find the entry of a Cloudflare Pages project from `pages_build_output_dir`: `_worker.js` in the build output, else the `functions/` folder. When there is none, the error says why and how to build.

## 0.13.4

### Patch Changes

- [#275](https://github.com/hamedniroomand/edgefit/pull/275) [`28ce3fb`](https://github.com/hamedniroomand/edgefit/commit/28ce3fb02efea8d9606b5432f09a1f74599841d0) - List the findings of each entry and target in `edgefit package --format json`. The new `findings` field holds the findings that `errors` and `warnings` count, with the same fields as the findings under `exports`, so a tool can read what failed and not only how many findings there are.

- [#283](https://github.com/hamedniroomand/edgefit/pull/283) [`f267df7`](https://github.com/hamedniroomand/edgefit/commit/f267df760cb4dc8fce80275592a842f47ecfad7c) - Report `process.report.getReport` on Cloudflare Workers as a `mismatch`. workerd returns an empty object, so code that reads a field of the report, such as `header.glibcVersionRuntime` in `better-sqlite3`, fails on Workers.

## 0.13.3

### Patch Changes

- [#267](https://github.com/hamedniroomand/edgefit/pull/267) [`f239a4d`](https://github.com/hamedniroomand/edgefit/commit/f239a4d51aaf4c7ecfeac09a518888119b922a18) - Read more CommonJS modules by export. Code that reads `module.exports.name` uses that export, a top-level `module.exports.name.key = value` counts with that export, `module.exports = function` and `= class` are read, and a class method with a computed name such as `[kName]` does not make the class run on load. These modules no longer count in full, so a finding that only some exports reach is listed under them, such as `node:console.Console` of `undici` under `MockAgent`.

- [#267](https://github.com/hamedniroomand/edgefit/pull/267) [`f239a4d`](https://github.com/hamedniroomand/edgefit/commit/f239a4d51aaf4c7ecfeac09a518888119b922a18) - List a finding under the export whose code loads its file, when only that export loads it. A file that an export requires inside a function, and the files that it imports, are no longer counted for the other exports. A file that a module requires at the top level still counts for every export, because it runs when the module loads.

## 0.13.2

### Patch Changes

- [#261](https://github.com/hamedniroomand/edgefit/pull/261) [`3c431ae`](https://github.com/hamedniroomand/edgefit/commit/3c431aee2c89e077b630b8833859f4d87d71a137) - Count a name that a file destructures from a Node.js module, as in `const { Console } = require('node:console')`, where the name is used and not where it is destructured. A name that is never used is not a finding. This moves the finding to the code that uses the name, and to the exports that reach it.

- [#258](https://github.com/hamedniroomand/edgefit/pull/258) [`a3b1daa`](https://github.com/hamedniroomand/edgefit/commit/a3b1daa3cefa51a898aafe110a6c7e7b4467a508) - Guard a finding in code that runs only when the project sets an option of the package, such as `if (options.http2)` in `fastify`. The finding is listed with `--verbose` and does not fail the check, unless a file of the graph sets the option. This clears the `node:http2` errors of `fastify` on workerd.

- [#256](https://github.com/hamedniroomand/edgefit/pull/256) [`4e6e8e1`](https://github.com/hamedniroomand/edgefit/commit/4e6e8e1f212290afed20009b7b14784fb79aa092) - Do not report a computed read as `unknown` when its key comes from a list that a `.filter(name => name in obj)` made, and the loop reads `obj[name]`. This clears the `unknown global[<expression>]` warning for `jsdom` on Bun and Deno.

## 0.13.1

### Patch Changes

- [#249](https://github.com/hamedniroomand/edgefit/pull/249) [`e7c2c74`](https://github.com/hamedniroomand/edgefit/commit/e7c2c742ece3dd2323bc4a588039d0c05f22dcea) - Read a computed key that is a parameter of a function of the file, when every call passes a known string, and a member of each object of a known list. Treat `x = obj[key]` followed by `if (typeof x !== 'function') x = fallback` as a check, like `obj[key] || fallback`. This clears the `unknown console[<expression>]` warning for `@opentelemetry/api`.

- [#246](https://github.com/hamedniroomand/edgefit/pull/246) [`521ff6a`](https://github.com/hamedniroomand/edgefit/commit/521ff6a3df456bf7f3f5e5a9b6102844f8482b60) - Do not report a computed access of a global as unknown when the code writes it, as in `globalThis[key] = value`, or reads it with a fallback, as in `globalThis[key] || Fallback`. Neither form needs an API that the target lacks.

- [#244](https://github.com/hamedniroomand/edgefit/pull/244) [`77a965e`](https://github.com/hamedniroomand/edgefit/commit/77a965ef911fd5d48de53e8ec38e1c50238023c3) - Treat a check for a global as a known branch on a target whose data says if it has the global. Code that only runs when a global is missing, or after a guard clause for a global the target lacks, is guarded and does not fail the check.

- [#250](https://github.com/hamedniroomand/edgefit/pull/250) [`3d52a66`](https://github.com/hamedniroomand/edgefit/commit/3d52a66daf589c06dbe1edf74544ce21a2f96692) - Read a computed key that is a string `const` which another file of the graph exports, also through a re-export of the name. A package that keeps its keys in a separate file, such as `effect`, no longer gets `unknown globalThis[<expression>]` for a read.

- [#248](https://github.com/hamedniroomand/edgefit/pull/248) [`31a32ea`](https://github.com/hamedniroomand/edgefit/commit/31a32ea0f75529297dd5f64786af536eff5a8cd3) - Leave a module out of the graph when only a `require()` behind `require.main === module` loads it, in a file that is not an entry. A package that keeps its CLI in a separate file no longer gets findings from that file.

- [#247](https://github.com/hamedniroomand/edgefit/pull/247) [`6f7719e`](https://github.com/hamedniroomand/edgefit/commit/6f7719e1df784f396ef96abb67e5f4f4a8d4ba96) - Read the `__toModule` helper of esbuild before 0.14 like `__toESM`. A package built with an old esbuild no longer gets an `unknown` warning for a module that it loads through this helper.

## 0.13.0

### Minor Changes

- [#227](https://github.com/hamedniroomand/edgefit/pull/227) [`6e1c38b`](https://github.com/hamedniroomand/edgefit/commit/6e1c38b9f33513a7c10d440604c74c060b6e6c6c) - Keep a resolve error with the target whose module graph failed, and check the other targets. Before, one target that could not resolve a module, such as `workerd` for `@node-rs/argon2` whose `browser` field selects a file that imports a module that is not installed, stopped the whole run, and Bun and Deno got no result. `check()` now returns `failed` for that target, `edgefit check` prints the other reports and then the error, `compare` shows a column for it, and the exit code is 2. `edgefit package` shows the cell of that target as not checked or as an error, and the other targets keep their result. When every target fails, the first error is still thrown.

### Patch Changes

- [#242](https://github.com/hamedniroomand/edgefit/pull/242) [`9bf3d56`](https://github.com/hamedniroomand/edgefit/commit/9bf3d56a2354f5b665f79874a631a86ae7713899) - Follow a Node.js module into a function that the code calls at once, as in `(function (stream) { stream.write('x'); })(process.stderr)`. A parameter, or a member of it, that a class extends counts as a parent class. So does the second argument of a helper of the file that sets `Child.prototype` from `parent.prototype`, as CoffeeScript writes `extend(Child, parent)`. A `.call`, `.apply` or `.bind` of a parameter is a use of the parameter itself.

- [#239](https://github.com/hamedniroomand/edgefit/pull/239) [`cd6d354`](https://github.com/hamedniroomand/edgefit/commit/cd6d3541f51a63f4164df34198ef3452f99f924c) - Read a computed key from a list of strings: a `for...of` name, the parameter of a `forEach` callback, an element of an array or of an object, a `.map` that joins a string, and a `const` that the file declares later. A `let` or a `var` holds each value written to it. A `typeof` check and an `if (!obj[key])` fallback guard the same read.

- [#233](https://github.com/hamedniroomand/edgefit/pull/233) [`762bfcf`](https://github.com/hamedniroomand/edgefit/commit/762bfcf59f305eab885d5f2015786f3121b3fa31) - Read JSONC and TOML config files with confbox. An invalid `tsconfig.json` gives no compiler options.

- [#236](https://github.com/hamedniroomand/edgefit/pull/236) [`400b711`](https://github.com/hamedniroomand/edgefit/commit/400b711063f0cc83fc07616e0b8dc64dc3b4202c) - Treat a `var` or `let` that holds a guard expression like a `const` when its block does not set the name again, so patterns such as `var ok = typeof FileReader !== 'undefined'` guard later uses.

- [#241](https://github.com/hamedniroomand/edgefit/pull/241) [`b208a08`](https://github.com/hamedniroomand/edgefit/commit/b208a08359af7c010f5e73653873ceeb9d030385) - A check of a computed key guards only a read through the name that the same scope declares. A key that a nested function writes, and a `var` with the name of a parameter or of a function, stay unknown.

- [#230](https://github.com/hamedniroomand/edgefit/pull/230) [`19f1d26`](https://github.com/hamedniroomand/edgefit/commit/19f1d260d52b96476e7b5f64b31866d6910fbbf4) - Report a missing module loaded by `require()` inside a function as `unknown`. Keep top-level missing loads as resolve errors. Apply the rule to project and package checks.

- [#235](https://github.com/hamedniroomand/edgefit/pull/235) [`01e1f5b`](https://github.com/hamedniroomand/edgefit/commit/01e1f5ba9bac3ed2470bbfb6b044b2dd278eb2bf) - Read a destructuring assignment from `import()` or `require()` as a load of those names. A `catch` that throws again only when `error.code` is not the code of a missing module guards the load of that module. On a target that lacks the whole module, it also guards the members that the rest of the `try` block reads.

- [#243](https://github.com/hamedniroomand/edgefit/pull/243) [`aff8915`](https://github.com/hamedniroomand/edgefit/commit/aff8915312258386e4dad333cd63dc9c2124061b) - Cover `nodemailer` 10.0.15 in the list of code that a package ships and a target does not run. The `node:child_process.spawn` finding of the sendmail transport is guarded on workerd for this release, as it is for 10.0.13 and 10.0.14.

- [#236](https://github.com/hamedniroomand/edgefit/pull/236) [`400b711`](https://github.com/hamedniroomand/edgefit/commit/400b711063f0cc83fc07616e0b8dc64dc3b4202c) - Guard the `domain` module behind a truthy read of `process.domain`, or a comparison that rules out `null`, because only that module sets the value, so code such as `asap` that loads `domain` only when `process.domain` is set gives no `unknown node:domain` warning.

- [#232](https://github.com/hamedniroomand/edgefit/pull/232) [`44a3bff`](https://github.com/hamedniroomand/edgefit/commit/44a3bff72d8232c228864ec346f3423923ebbc3b) - Leave out CLI code behind `require.main === module` in imported CommonJS files. Keep CLI code when the file is a project entry.

- [#234](https://github.com/hamedniroomand/edgefit/pull/234) [`e90b8a6`](https://github.com/hamedniroomand/edgefit/commit/e90b8a6666fd5e6ca72504fa2c1de4408f190c68) - Follow a re-export of a Node.js module. `export { promises as fsp } from 'node:fs'` is `node:fs.promises` under `fsp`. `export * as fs from 'node:fs'` is the module under `fs`.

## 0.12.1

### Patch Changes

- [#225](https://github.com/hamedniroomand/edgefit/pull/225) [`2eebdef`](https://github.com/hamedniroomand/edgefit/commit/2eebdefd8985c7c1dbf9fff186c127b10ee748c2) - Leave out a module that the `browser` field of a package maps to `false`. esbuild names it `(disabled):…`, and edgefit tried to open that name as a file, so `edgefit check` and `edgefit package` stopped with ENOENT on a package such as `sanitize-html`. An import of such a module now gives nothing.

## 0.12.0

### Minor Changes

- [#222](https://github.com/hamedniroomand/edgefit/pull/222) [`6e58d71`](https://github.com/hamedniroomand/edgefit/commit/6e58d7120aa10bda38aabf78e7bd5f1aef936ec0) - Read `module.exports = name` as the whole export of a CommonJS file when `name` holds a Node.js module, as `protobufjs` and `@protobufjs/fetch` write it with `var fs = null; try { fs = require('fs') } catch {}`. A file that binds the result of `require()` to a name, or destructures it, gets the members it reads as uses of the module, with its own guards. When every file that loads it does so, the module is no longer reported as `unknown` in the exporting file. `data/stored-modules.json` lists the one case that no rule follows: `protobufjs` stores the module in a property of another export object and reads it in a third file. `firebase/firestore` on Deno no longer has the two `unknown node:fs` warnings.

## 0.11.0

### Minor Changes

- [#202](https://github.com/hamedniroomand/edgefit/pull/202) [`e58940d`](https://github.com/hamedniroomand/edgefit/commit/e58940d6854c7b98f454aeb646f2780c27460c2f) - Read `exports.name = { … }` as the export `name`. The functions and methods in the object count once the export is used. Any other value in it, such as a call, a member read or a spread, counts when the module loads. A CommonJS module with such an export, such as `credentials` in `@grpc/grpc-js`, can now be traced, so the exports that nothing uses are left out of the check.

- [#204](https://github.com/hamedniroomand/edgefit/pull/204) [`7b03938`](https://github.com/hamedniroomand/edgefit/commit/7b039385698ef216bbf5b7605e4ab9d834fb2283) - Read more forms of a CommonJS module, so that a file such as `index.js` of `mysql2` can be traced. `exports.__defineGetter__('name', fn)` is a getter export. `exports.name = <value>` is an export when the module computes the value when it loads, and `exports.other = exports.name` is the same export under another name. `module.exports = name` is read when `name` is a function or class of the module that nothing else names. A `require` inside a function asks for its module only when the function is used. A Worker that imports `createConnection` from `mysql2` no longer gets the finding of `createServer`.

- [#206](https://github.com/hamedniroomand/edgefit/pull/206) [`166aa7c`](https://github.com/hamedniroomand/edgefit/commit/166aa7ca4634ea076b97d49cfc702b44b08b0649) - List the findings that only some exports of a package entry reach under those exports, and do not count them in the status of the entry. `edgefit package mysql2` now passes on Workers, with `createServer` named with its `mismatch node:net.createServer`, because only that export needs a port that a Worker cannot open. The package result has `exports` for each entry and `worstExport` for each target, `edgefit package` prints a line for each export and the worst export, and the package table shows the worst export as a third mark and in the row detail. `check` takes the option `byExport`, which sets `Finding.exports`. The result version stays 2, since the fields are new.

- [#203](https://github.com/hamedniroomand/edgefit/pull/203) [`09ada3b`](https://github.com/hamedniroomand/edgefit/commit/09ada3b4b02da5aae46dfddd0c59581ce013196d) - Add `data/stored-modules.json`, a reviewed list of package files that keep a Node.js module in a lookup table and read only some members of it. A listed file counts as a use of those members, so the module is no longer reported as `unknown`. The first entry is `follow-redirects`, which `axios` uses for `node:http` and `node:https`. `edgefit package axios` now passes on Deno.

### Patch Changes

- [#207](https://github.com/hamedniroomand/edgefit/pull/207) [`15e7e05`](https://github.com/hamedniroomand/edgefit/commit/15e7e0509da99f3672c1ee618daf3c19c2fdaf04) - Cover `nodemailer` 10.0.14 in the list of code that a package ships and a target does not run. The `node:child_process.spawn` finding of the sendmail transport is guarded on workerd for this release, as it is for 10.0.13.

- [#208](https://github.com/hamedniroomand/edgefit/pull/208) [`39c5dfc`](https://github.com/hamedniroomand/edgefit/commit/39c5dfc839859a90136bdc36a977179714b98470) - Cover `postal-mime` 4.0.3 and 4.0.4 in the list of code that a package ships and a target does not run. The `FileReader` finding of `blobToArrayBuffer` is guarded on workerd and Bun for these releases, as it is for 4.0.2.

## 0.10.0

### Minor Changes

- [#191](https://github.com/hamedniroomand/edgefit/pull/191) [`8f298a1`](https://github.com/hamedniroomand/edgefit/commit/8f298a16362e39dc540a99b5aa3bf185ced52014) - Read a template literal or a `+` of strings and `const` strings as the string it spells, for `require()` and `import()`. The call ``require(`cardinal${SUFFIX}`)`` with `const SUFFIX = ''` is a `require('cardinal')` and no longer an `unknown` access. A join with a name that is not a `const` string stays `unknown`.

- [#195](https://github.com/hamedniroomand/edgefit/pull/195) [`c7f1a8c`](https://github.com/hamedniroomand/edgefit/commit/c7f1a8c7317c71fa4073df5142442723ab2cd9b5) - Read `import * as ns from './file'` the same way as a `require` that is only read by member: the file is asked only for the members read from `ns`, and a Node.js module that it exports under one of them is that module in the reading file. A `ns` that is passed on, stored, exported again or read with a computed key still asks for all of the file. A file that is imported as a namespace no longer reports the unused exports of the file as findings, so `edgefit check` can show fewer findings. The ESM and the CommonJS build of one package now give the same result.

- [#194](https://github.com/hamedniroomand/edgefit/pull/194) [`beb30b1`](https://github.com/hamedniroomand/edgefit/commit/beb30b121d839d11ea4fdbd2fc17c85c3d018bc4) - Follow a variable that is set to a module in a `try` and to a literal, an object, an array or a template in the `catch`, as in `let http2; try { http2 = require('node:http2') } catch { http2 = { constants: {} } }`. The fallback is no longer a second write. A second write that may hold a module, such as `m = other ? require('b') : null`, still is. `edgefit package cheerio` gives ✓ on Bun and Deno.

- [#195](https://github.com/hamedniroomand/edgefit/pull/195) [`c7f1a8c`](https://github.com/hamedniroomand/edgefit/commit/c7f1a8c7317c71fa4073df5142442723ab2cd9b5) - Follow a file that another file loads with `const x = require('./file')` or `const x = await import('./file')` and only reads by member, as in `x.crypto.randomBytes(8)`. The module that the file exports under `crypto` is that module in the file that reads it, and the export is no longer `unknown`. This is the form that `tsc` writes for CommonJS. A name that is passed on, stored, written to or read with a computed key keeps the `unknown`. `edgefit package @anthropic-ai/sdk` gives ✓ on Bun and Deno for `./client.js`, `./index.js` and `./resources.js`.

- [#193](https://github.com/hamedniroomand/edgefit/pull/193) [`c970e1c`](https://github.com/hamedniroomand/edgefit/commit/c970e1c2d1685c42648db65e7bffa2dff5a47a34) - Read an object whose values are all functions that only return `require('node:x')` as the loads of those modules, when every use of the object is a call of one of its functions, as in `loaders[name]()`. A call with a key that is not a known string counts every module of the object. `undici` writes this for its runtime checks. An object that the code passes on, or reads without a call, stays `unknown`.

- [#188](https://github.com/hamedniroomand/edgefit/pull/188) [`b594ff4`](https://github.com/hamedniroomand/edgefit/commit/b594ff40829ac9c38d6959d63b9a101e9a0327c7) - Report a package that loads a native addon through a loader, such as `node-gyp-build`, `bindings`, `node-pre-gyp` or a platform package with a `.node` file, as a native addon. `edgefit package sqlite3`, `bcrypt` and `better-sqlite3` now fail on workerd, netlify-edge and vercel-edge and pass on Bun and Deno. The computed `require` inside such a loader is no longer reported as `unknown`.

- [#197](https://github.com/hamedniroomand/edgefit/pull/197) [`6b00e3a`](https://github.com/hamedniroomand/edgefit/commit/6b00e3a3e12bf8b2e3bd31b93c9eec22a8756f56) - Add `--main <subpath>` to `edgefit package`, and a `main` option to `checkPackage`. A package without a `.` entry, such as `firebase`, can name the subpath that stands for it. The result of each target then comes from that subpath, the output prints `main entry: ./app`, and the worst subpath is still named when it is worse. The JSON result has `main`, and a row of the package table can set it.

- [#192](https://github.com/hamedniroomand/edgefit/pull/192) [`783525c`](https://github.com/hamedniroomand/edgefit/commit/783525c213e19383a02444dc4e4538f626d7e7d9) - Bind the names of `const [a, b] = await Promise.all([x, y])` by position, when an element is a module that edgefit tracks: a Node.js module, `import()` of one, or a call of a function that only imports its argument. The name, or an object pattern such as `{ default: fs }`, then counts the members that the code reads on it. A spread or a hole in the list, a rest element, and an element that is not a module leave the names after them unbound. `edgefit package elysia` gives ✓ on workerd, Bun and Deno. A call of a function that only imports its argument also binds a name that holds its result, as in `const fs = await load('node:fs')`.

- [#189](https://github.com/hamedniroomand/edgefit/pull/189) [`3cd8b04`](https://github.com/hamedniroomand/edgefit/commit/3cd8b0402b233a9fa8c51d262d313ee037ca4999) - Read a module that is passed to a function of the same file as the members that the function reads on that parameter. `print(process.stderr)` with `stream.write()` inside `print` is a use of `process.stderr.write` and no longer an `unknown` access. The same goes for a module in an object literal that is passed that way. A parameter that the function stores, returns, passes on or sets keeps the `unknown`.

- [#189](https://github.com/hamedniroomand/edgefit/pull/189) [`3cd8b04`](https://github.com/hamedniroomand/edgefit/commit/3cd8b0402b233a9fa8c51d262d313ee037ca4999) - List a `require()` or `import()` of a name that the user of the code gives as a note, not as an `unknown` finding. A parameter of the function around it, a property of one, or a value set from one gives the name, as in `require(options.engine)`, when the file does not call that function by its name. `edgefit package express` gives ✓ with the note `loads a module the user names (view.js:81)`. `edgefit check` prints the same note, with the name of the package, under the target header, and the JSON output has it as `suppliedLoads`. A name built with a prefix, such as `'./locales/' + name`, stays `unknown`.

### Patch Changes

- [#189](https://github.com/hamedniroomand/edgefit/pull/189) [`3cd8b04`](https://github.com/hamedniroomand/edgefit/commit/3cd8b0402b233a9fa8c51d262d313ee037ca4999) - List the `mongocryptd` spawn of `mongodb` 7.6.0 as unreached on workerd, as for 7.7.0. `edgefit package mongoose`, which bundles 7.6.0, gives ✓ on workerd.

## 0.9.3

### Patch Changes

- [#166](https://github.com/hamedniroomand/edgefit/pull/166) [`5423d5e`](https://github.com/hamedniroomand/edgefit/commit/5423d5e61ea4b8f9067b2792ec615a149c532399) - Read a member in any place of an `&&` or `||` chain as a check when the chain only decides an `if`, a loop, a `?:` test or a `!`. `if (a && globalThis.BroadcastChannel && b)` no longer reports `BroadcastChannel` on its own line.

- [#173](https://github.com/hamedniroomand/edgefit/pull/173) [`cf55110`](https://github.com/hamedniroomand/edgefit/commit/cf551101d5086f5743eaab5bcd8ef56791b3e0c5) - Read a computed key that holds a plain string, or a member of an object whose values are all plain strings, as those strings. `console[method]()` with `const method = Methods[level]` checks each method and is no longer reported as `unknown`. A `let`, a parameter, or an object with another kind of value stays `unknown`.

- [#177](https://github.com/hamedniroomand/edgefit/pull/177) [`24f5fe4`](https://github.com/hamedniroomand/edgefit/commit/24f5fe4804d82e4eacd2a692d382c5313cb3e46f) - Treat `fs.F_OK` as supported on Deno. The member is missing there, but `fs.access` takes an undefined mode as `F_OK`, so `fs.access(path, fs.F_OK, callback)` works the same. `fs.R_OK`, `fs.W_OK` and `fs.X_OK` are still reported, because an undefined mode checks only that the file exists. The data has a new field, `missingHarmless`, for an API that is missing on purpose, so the weekly runtime probe does not report it as stale.

- [#169](https://github.com/hamedniroomand/edgefit/pull/169) [`b21aef3`](https://github.com/hamedniroomand/edgefit/commit/b21aef376921b62add23729e989330d59f15a2fd) - Read `const { a, b } = await import('./file')` as an import of the names `a` and `b`. The file is asked for those names only, so code that nothing uses is left out, and a Node.js module that the file exports under one of them is followed in the importing file. An `import()` that is stored whole, passed on, or destructured with a rest element or a nested pattern still takes the whole file.

- [#169](https://github.com/hamedniroomand/edgefit/pull/169) [`b21aef3`](https://github.com/hamedniroomand/edgefit/commit/b21aef376921b62add23729e989330d59f15a2fd) - Follow a Node.js module that one file exports under a name and another file of the graph imports by that name. `crypto.createHash()` in the importing file counts as a use of `node:crypto`, and the export is no longer reported as `unknown`. The export stays `unknown` when nothing imports the name, when a file imports the whole file, or when it is re-exported again.

- [#169](https://github.com/hamedniroomand/edgefit/pull/169) [`b21aef3`](https://github.com/hamedniroomand/edgefit/commit/b21aef376921b62add23729e989330d59f15a2fd) - Read `const { a } = require('./file')`, and the form that `tsc` writes for `import()` in CommonJS, as an import of the name `a`, and read `exports.name = binding` of a Node.js module as an export of it. A Node.js module that one CommonJS file exports and another destructures is followed in the importing file. A `require()` that is stored whole or read as `require('./file').name` still takes the whole file.

- [#165](https://github.com/hamedniroomand/edgefit/pull/165) [`f369253`](https://github.com/hamedniroomand/edgefit/commit/f369253631fa71f3d928dbfed855624e6405ad1e) - Read an operand of `||` or `??` as a check for an API, as in `util.getCallSites ?? util.getCallSite`. An API that the target lacks gives no finding there, and an API that exists and throws still does. A value that is called in place, such as `(x.y || z)()`, and the right operand of an expression whose left operand is not an API are still uses.

- [#167](https://github.com/hamedniroomand/edgefit/pull/167) [`bd13cd9`](https://github.com/hamedniroomand/edgefit/commit/bd13cd9150f79a2749b1d57f7757df03dcd84aec) - `edgefit package` takes the result of a target from the main entry (`.`). The worst subpath is named on a `worst subpath` line, and in the `worst` field of the JSON result, when it is worse. The package table does the same. In the result, `summary` now means the main entry, and the result version is 2. The aggregate of the table has a `worst` field instead of `main` and `decidedBy`. A package without a main entry takes its worst subpath, as before.

- [#168](https://github.com/hamedniroomand/edgefit/pull/168) [`1c4cce0`](https://github.com/hamedniroomand/edgefit/commit/1c4cce0e3720535f3a8e1c934f6cbd147a9552d0) - `edgefit package` lists an optional peer dependency that is not installed as a note of the entry, not as an `unknown` warning. The entry status comes from the other findings. `edgefit check` on a project still reports it as `unknown`.

- [#172](https://github.com/hamedniroomand/edgefit/pull/172) [`5ed13c0`](https://github.com/hamedniroomand/edgefit/commit/5ed13c05ada4e6dc7d37f28aa951e513447b3e51) - Follow a function with no parameter that only returns `require('node:x')`, with or without a `try` whose `catch` returns nothing. A variable that holds the call is a module binding, so the members that the code reads are checked, and the `require` inside the function is no longer reported as passed on. A function that is exported, passed on, or has a parameter or a second statement is not followed.

- [#175](https://github.com/hamedniroomand/edgefit/pull/175) [`5a8df74`](https://github.com/hamedniroomand/edgefit/commit/5a8df74755b8f7679dd40c93f8458b11f6c0979b) - List the sendmail transport of `nodemailer` and the `mongocryptd` spawn of `mongodb` as code that `workerd` never reaches. Both start a local process that a Worker does not have. The two packages no longer fail on `node:child_process.spawn`.

- [#174](https://github.com/hamedniroomand/edgefit/pull/174) [`df689eb`](https://github.com/hamedniroomand/edgefit/commit/df689eb5c915ac871e52b790f9d81db3cc82e00b) - List the browser-only paths of `@supabase/auth-js` and `@supabase/realtime-js` as code that `workerd` and Bun never reach: the `navigator.locks` lock that only the deprecated `lock` option uses, and the Web Worker heartbeat that only the `worker` option starts. `@supabase/supabase-js` no longer fails on them.

- [#164](https://github.com/hamedniroomand/edgefit/pull/164) [`365bfd5`](https://github.com/hamedniroomand/edgefit/commit/365bfd5e447ab59b029651a6893d1176bf435722) - Guard an API that exists and throws inside a `try` block whose `catch` does not throw again. A promise that nothing awaits is still reported, and a check such as `if (x.y)` still does not protect an API that exists and throws.

## 0.9.2

### Patch Changes

- [#147](https://github.com/hamedniroomand/edgefit/pull/147) [`f534708`](https://github.com/hamedniroomand/edgefit/commit/f534708d9192ed3f8a7f64f1f75ae009305cf76a) - Follow a variable that holds a value when it is declared and is set once to a required module, such as `var crypto = null; crypto = require('crypto')`. A member read on the variable is a use of the module, and a check on it is a guard.

- [#144](https://github.com/hamedniroomand/edgefit/pull/144) [`1c97f9d`](https://github.com/hamedniroomand/edgefit/commit/1c97f9d3bd6a98e5f224e95cf56e7cfa319a2a60) - Do not report a computed read of the global object that is only compared. `globalThis[name] === value` no longer gives an `unknown` warning. A call, a member read or a value passed on is still reported.

- [#145](https://github.com/hamedniroomand/edgefit/pull/145) [`e51d8cc`](https://github.com/hamedniroomand/edgefit/commit/e51d8ccdcac3aa911953684ca70cceb4293d6af1) - An exported alias of a global that the target has, such as `export { FastURL }` for `URL`, is no longer reported as unknown.

- [#142](https://github.com/hamedniroomand/edgefit/pull/142) [`1d367a3`](https://github.com/hamedniroomand/edgefit/commit/1d367a36203391660b2f719365313c457122cd75) - Read a conditional of the global object, such as `typeof window !== 'undefined' ? window : globalThis`, as an alias of the global object. A member check through the alias now guards the same global.

- [#148](https://github.com/hamedniroomand/edgefit/pull/148) [`7712c77`](https://github.com/hamedniroomand/edgefit/commit/7712c77eaa97c22a207a5c79ece3c56df3b995c3) - Follow a function that only runs `import(specifier)` for its one parameter, such as `const load = specifier => import(specifier)`, when every use of it is a call with a literal. Each call is read as an import of the literal, and the module is added to the graph. A function that is exported, passed on, or called with anything else is still reported as `import(<expression>)`.

- [#143](https://github.com/hamedniroomand/edgefit/pull/143) [`227c3a2`](https://github.com/hamedniroomand/edgefit/commit/227c3a284dd37d2a3073843dd18bb0a17d8411dd) - Read optional chaining as a check. `a?.b` and `a?.b?.()` no longer use `b`, and an `if` that tests them guards its branch. A guarded use of an API that the data does not cover is listed as guarded, not as an `unknown` warning.

- [#150](https://github.com/hamedniroomand/edgefit/pull/150) [`9be1e09`](https://github.com/hamedniroomand/edgefit/commit/9be1e09c5a574487e2a5750baf8476826158eef5) - List the `FileReader` fallback of `postal-mime` as code that `workerd` and Bun never reach. Both have `Blob.prototype.arrayBuffer`, which the function checks first, so the finding is reported as guarded.

- [#146](https://github.com/hamedniroomand/edgefit/pull/146) [`bebf6d6`](https://github.com/hamedniroomand/edgefit/commit/bebf6d60af95c28da083c8dd6f80aa1e1e689178) - Read a call through a sequence expression, such as `(0, ns.member)()` in `tsc` output, as a call of the member. A module that the call reaches through `__importDefault` is no longer reported as passed on as a value.

## 0.9.1

### Patch Changes

- [#139](https://github.com/hamedniroomand/edgefit/pull/139) [`9e46e8f`](https://github.com/hamedniroomand/edgefit/commit/9e46e8f6dbfdc3258066724b4ddf2bfa19595767) - Do not report a write to a missing member as unsupported. `process.report.excludeNetwork = true` no longer gives an error on Bun, because the write does not throw when `process.report` exists. A write to a member of a missing object is still reported.

- [#138](https://github.com/hamedniroomand/edgefit/pull/138) [`5394622`](https://github.com/hamedniroomand/edgefit/commit/5394622304c6e22e9b912273886bb52a3642c774) - Accept an optional peer dependency when the project root is behind a symlink. `edgefit package` on macOS no longer gives `?` for a package with an optional peer.

- [#140](https://github.com/hamedniroomand/edgefit/pull/140) [`6a06a99`](https://github.com/hamedniroomand/edgefit/commit/6a06a99d3c21c568d2ff39285076d2e798fb73ff) - Stop the `tsconfig.json` search at the project root. A config above the root no longer makes an import that the project uses only as a type fail to resolve. A project with no config of its own is checked as if the bundler had none.

- [#149](https://github.com/hamedniroomand/edgefit/pull/149) [`25d2e7b`](https://github.com/hamedniroomand/edgefit/commit/25d2e7ba6be5d473e545c7d15361f7e6533dbdff) - `edgefit package` lists a subpath that needs a module the package does not declare as not checked, instead of failing the whole package. The result of the other subpaths decides the row.

## 0.9.0

### Minor Changes

- [#107](https://github.com/hamedniroomand/edgefit/pull/107) [`34bd26d`](https://github.com/hamedniroomand/edgefit/commit/34bd26d5d3851a56d0f1ecb55a175ef88d6ea3e9) - Add a stable `id` to each finding in the JSON report, and publish the JSON schema of the report. The npm package includes the schema as `edgefit/schema/report-v2.json`. Build output with no file of the project is now one finding for each API, so `edgefit diff` does not report it as fixed and new when a chunk name changes.

## 0.8.0

### Minor Changes

- [#106](https://github.com/hamedniroomand/edgefit/pull/106) [`6414a3a`](https://github.com/hamedniroomand/edgefit/commit/6414a3a75c53aaeeed90fb4fadd7ae30b5fa0829) - Check a Deno workspace member. The member inherits the `imports` of the workspace root, and `jsr:` imports of workspace members are followed. The warning for another `jsr:` package names the package.

- [#120](https://github.com/hamedniroomand/edgefit/pull/120) [`7863694`](https://github.com/hamedniroomand/edgefit/commit/786369407ca866fa6b0f75043add8459f09d3a6c) - The `netlify-edge` target now uses what edgefit measured on Netlify. Netlify runs Deno 2.3.1, so the report names that version. `child_process` and the `fs` write APIs are now errors, because Netlify blocks subprocesses and grants write access to `/tmp` only. APIs that Deno 2.3.1 has and later Deno releases removed, such as `util.isString`, are no longer reported.

- [#123](https://github.com/hamedniroomand/edgefit/pull/123) [`09dd24e`](https://github.com/hamedniroomand/edgefit/commit/09dd24e6f718d820ab5fb6b3db3763a2b488d20f) - The `vercel-edge` target now uses what edgefit measured on Vercel, as middleware and as an edge function. `DOMException`, `WeakRef` and `FinalizationRegistry` are reported as missing, because edge functions lack them, and `async_hooks.AsyncResource` is reported as missing, because middleware lacks it. Each note names the one that has the API. Next.js's own use of `WeakRef` is reported as guarded, because Next.js checks for `FinalizationRegistry` first.

## 0.7.0

### Minor Changes

- [#111](https://github.com/hamedniroomand/edgefit/pull/111) [`1aabf8c`](https://github.com/hamedniroomand/edgefit/commit/1aabf8c3bda7b13c77ff17894dc2257496af2177) - A CommonJS module that requires another module through a compiler helper now asks that module only for the members it reads. The helpers are the members of `@swc/helpers`, the `__importDefault`, `__importStar` and `__exportStar` that `tsc` defines, and the same helpers of `tslib`. Any other wrapper still asks for all of the module.

- [#109](https://github.com/hamedniroomand/edgefit/pull/109) [`773c11a`](https://github.com/hamedniroomand/edgefit/commit/773c11a1f503620035e79e22d6bb7a2c1facde05) - Report `require(<expression>)` as an error on `vercel-edge`. Vercel bundles a static `require`, but a `require` whose module is computed at runtime cannot work there. It stays an `unknown` warning on the other targets, and inside `try`.

- [#110](https://github.com/hamedniroomand/edgefit/pull/110) [`68a1189`](https://github.com/hamedniroomand/edgefit/commit/68a118921b1ae4be770b77c6b30d0343317b9782) - The `vercel-edge` target now warns on `WebAssembly.instantiate` when its first argument is not an imported `.wasm` module, since Vercel's Edge runtime does not compile Wasm from bytes.

## 0.6.3

### Patch Changes

- [#102](https://github.com/hamedniroomand/edgefit/pull/102) [`2749b14`](https://github.com/hamedniroomand/edgefit/commit/2749b146f8297a286534a59238c169eb95fdf5fe) - Treat a class that extends a Node.js class, or `util.inherits` with one, as a use of that class. The rest of the module is no longer reported as `unknown`.

- [#104](https://github.com/hamedniroomand/edgefit/pull/104) [`fb9542c`](https://github.com/hamedniroomand/edgefit/commit/fb9542c20e3577f14c37afab564d8b4654990bb9) - Follow a variable that is declared without a value and set once to a required module, such as `let c; c = require('node:crypto')`. Its members now count as uses of the module, and no `unknown` warning shows.

- [#103](https://github.com/hamedniroomand/edgefit/pull/103) [`fdb804b`](https://github.com/hamedniroomand/edgefit/commit/fdb804b7d42d7510f7a88bb06feba28866858f55) - Do not report a computed access with a symbol key held in a `const`.

- [#101](https://github.com/hamedniroomand/edgefit/pull/101) [`879bf74`](https://github.com/hamedniroomand/edgefit/commit/879bf741b1547c174f5f9d1acb41c4428a7dbcb0) - Stop reporting Web APIs and `process` members as missing on Bun, Deno and workerd when the runtime has them, such as `AbortSignal.any` on Bun. The probe now also looks up the Web APIs that the data marks missing.

## 0.6.2

### Patch Changes

- [#100](https://github.com/hamedniroomand/edgefit/pull/100) [`34c3878`](https://github.com/hamedniroomand/edgefit/commit/34c3878ce2f6cd82fb85b76096322c14a21ffb58) - Report a native addon as a finding instead of stopping the check.

- [#98](https://github.com/hamedniroomand/edgefit/pull/98) [`24a4791`](https://github.com/hamedniroomand/edgefit/commit/24a47911614451a1eaa6ba9dc86ed58898275752) - Stop reporting a constant value of a Node module as mocked on `workerd` when the unenv polyfill provides it, such as `EOL` from `node:os`. Functions and classes are still reported.

## 0.6.1

### Patch Changes

- [#93](https://github.com/hamedniroomand/edgefit/pull/93) [`7ae1c43`](https://github.com/hamedniroomand/edgefit/commit/7ae1c4326239dd879c217344334a68f3f465ca76) - An optional peer dependency that is not installed no longer makes a package `?`. When an import fails and the importing package lists the module in `peerDependenciesMeta` as optional, edgefit leaves the module out and reports an `unknown` warning that names it. Other imports that fail still give `?`.

- [#96](https://github.com/hamedniroomand/edgefit/pull/96) [`f374838`](https://github.com/hamedniroomand/edgefit/commit/f374838faa5aef415b760c1daedec3ab43a32639) - A Node.js module that code stores in a global the target already has, such as `globalThis.crypto ??= crypto`, no longer gives an `unknown` warning. The store only runs when the global is missing, so edgefit lists it as guarded. The forms are `??=`, `||=`, and an assignment after a check such as `if (!globalThis.crypto)`. The warning stays on a target that lacks the global.

- [#97](https://github.com/hamedniroomand/edgefit/pull/97) [`9b5801b`](https://github.com/hamedniroomand/edgefit/commit/9b5801b9f17b83ff9f15af363b15769665e2e40b) - An import that is only used as a type no longer gives a finding. A bundler drops such an import from a TypeScript file, so `import { ServerResponse } from 'node:http'` that is only used in `as ServerResponse` uses no API. When an import has some names used as values, edgefit reports only those names. The check still keeps every import when the nearest `tsconfig.json` sets `verbatimModuleSyntax`, `preserveValueImports`, or `importsNotUsedAsValues` to `preserve` or `error`.

## 0.6.0

### Minor Changes

- [#75](https://github.com/hamedniroomand/edgefit/pull/75) [`f81a75d`](https://github.com/hamedniroomand/edgefit/commit/f81a75dcb62e73adeb57c839846e91639a5313b4) - `--entry` can be given more than once, and `entry` in the config can be an array. Both accept globs, which skip `node_modules`. All entries are resolved in one build, so a module shared by two entries is scanned once and its findings are reported once. Netlify Edge checks every function without `--entry`. A target with no entry of its own uses the entries of the first target that has some, and the report notes it. The JSON report is version 2: `entry` is now `entries`. `edgefit diff` still reads a version 1 report as the base. The Action's `entry` input takes one entry per line.

- [#76](https://github.com/hamedniroomand/edgefit/pull/76) [`15a1cf2`](https://github.com/hamedniroomand/edgefit/commit/15a1cf22cd939cd8cbde8459131b8181c4920f60) - Every target finds its own entries. Bun reads `package.json` `module`, then the start and dev scripts, then `index.ts`. Deno reads `deno.json` `exports`, then the `start` and `dev` tasks, then `main.ts`. Vercel Edge takes the middleware and every `api/**`, `pages/api/**` and `app/**/route.*` file that sets `runtime: 'edge'`. Netlify Edge also takes functions that export `config` with a `path` or `pattern`. Workerd, Bun and Deno fall back to `package.json` `exports`, `module` and `main`, then `src/index.*` and `index.*`. Entries read from a command or a file name are marked as guessed in the report. Nothing is guessed at a workspace root. A target with no entry is skipped, and the text, GitHub, `diff` and `compare` output list what it searched; the JSON reports have a `skipped` list. See [How entries are found](https://edgefit.kitdev.space/guide/configuration#how-entries-are-found).

- [#78](https://github.com/hamedniroomand/edgefit/pull/78) [`d8eb3e4`](https://github.com/hamedniroomand/edgefit/commit/d8eb3e45ebe85f7a385244b7ce8c36c5bad78842) - `--built` takes Netlify framework output. `edgefit check --target netlify-edge --built .netlify` checks the functions in `.netlify/edge-functions/manifest.json`, which SvelteKit's Netlify adapter writes with `edge: true`, and every function in `.netlify/v1/edge-functions`, the Frameworks API folder. The `netlify-edge` target finds the output on its own and adds it to the functions of the project, since Netlify deploys both. Code in a folder a framework generates, such as `.svelte-kit`, is reported under `build output` and not under `your code`.

- [#70](https://github.com/hamedniroomand/edgefit/pull/70) [`6087bde`](https://github.com/hamedniroomand/edgefit/commit/6087bde7bec74e9d57021db97800fcd955e28c8c) - CommonJS modules are read by export name, so code the project never uses from them no longer produces findings. `exports.name = …`, `module.exports = { … }`, `module.exports = require('…')`, `Object.defineProperty(exports, …)` and the getter helpers that TypeScript and SWC emit (`_export(exports, { … })`, `_export_star`) give a module named exports. What a module takes from a `require`d module is the members it reads from it (`dep.name`, `const { name } = require('dep')`, `require('dep').name`, through `_interop_require_default` and `_interop_require_wildcard` too). A module whose exports cannot be read this way is still checked in full. A Next.js middleware that only imports `NextResponse` from `next/server` no longer reports `process.cwd` from Next's server rendering code. See [Reachability follows imported names](https://edgefit.kitdev.space/guide/limitations#reachability-follows-imported-names).

- [#78](https://github.com/hamedniroomand/edgefit/pull/78) [`d8eb3e4`](https://github.com/hamedniroomand/edgefit/commit/d8eb3e45ebe85f7a385244b7ce8c36c5bad78842) - `--built` takes a Vercel Build Output API layout. `edgefit check --target vercel-edge --built .vercel/output` checks every Edge function in it, from the `runtime` and `entrypoint` of each `.vc-config.json`, and nothing else in that file is read. The `vercel-edge` target also finds the output on its own when the source has no entry, after the middleware and the Edge routes in the source. A note says when the output is older than the code, the lockfile or `package.json`. Findings in a bundle are mapped through the sourcemaps Next.js writes beside it, including sources written as relative paths from where it built. Turbopack's wrapper for a Node.js built-in, `e.x("node:timers", () => require("node:timers"), !0)`, and the lazy form of it, bind to the module, so a read from a module Vercel lacks is reported in the bundle, at the file that wrote it. Code in the output that no sourcemap maps to a file of the project, such as a bundler's own wrappers, is reported under `build output` and not under `your code`. This includes output that has no sourcemap at all, which was reported as `your code` before, and the search for a source that is not beside its map stops at the workspace or the repository root. A new `data/unreached.json` lists code that a package ships and a target never runs, and findings in it are guarded with the reason. It covers four uses in Next.js 16.3.8's Edge bundle, which are the only findings of a built Next.js middleware and Edge route.

### Patch Changes

- [#78](https://github.com/hamedniroomand/edgefit/pull/78) [`d8eb3e4`](https://github.com/hamedniroomand/edgefit/commit/d8eb3e45ebe85f7a385244b7ce8c36c5bad78842) - A condition made only of literals, such as `'edge' === 'nodejs'`, `!0`, `void 0 === void 0` or `typeof 'x' === 'string'`, is a constant, and the branch it rules out is treated as removed, like a `process.env.NODE_ENV` check. On the `vercel-edge` target, the global `process.env` is allowed as a whole (`Object.keys(process.env)`, `const { FOO } = process.env`, `process.env = …`), where only `process.env.FOO` was accepted before. An import of `node:process` is reported there: only the global exists on Vercel's Edge runtime, and `node:process` is not one of the allowed modules. Other targets read the global and the module the same way, as before.

- [#76](https://github.com/hamedniroomand/edgefit/pull/76) [`15a1cf2`](https://github.com/hamedniroomand/edgefit/commit/15a1cf22cd939cd8cbde8459131b8181c4920f60) - The settings line of a report says where the entries came from, for example `entries from wrangler.jsonc "main"`. A target that finds no entry uses another target's only when that target read it from a declaration, and Netlify Edge and Vercel Edge never do. A target left without an entry is skipped, and the report says where it looked. The run fails only when no target has an entry, and the error lists where each target looked.

## 0.5.1

The weekly probe's summary for the oldest Netlify Deno is short enough to review. The package itself does not change.

### Changed

- The probe job summary groups where a runtime and the data disagree by module, with a count, and folds the full list away. It leaves out aliases that repeat another line with the same result (`x.default.y`, `sys` for `util`, the nested `path.posix` and `path.win32` names). It has three sections: present in the data but missing at runtime (possible false passes), missing as a named export only, and unusable in the data but present at runtime. The `deno (netlify-min)` summary went from about 680 lines to 48.

## 0.5.0

Fewer false alarms, suggested fixes, Netlify Edge and Vercel Edge targets, and `edgefit package` with a compatibility table.

### Added

- Findings suggest a fix. A change of setting is worked out from the check: a finding that the `nodejs_compat` flag removes says to add it, and a module gated by a compatibility date says which date, or which flag, to use. Reviewed fixes for packages and APIs come from the new `data/suggestions.json`, each with a source link, and start with file watching and process spawning on Workers. The fix shows as a `fix:` line in the text report, as `suggestion` on each finding in the JSON report, and in the GitHub annotations and the pull request comment. See [Suggested fixes](https://edgefit.kitdev.space/contributing/suggestions) to add one.
- Code that only runs on another runtime is guarded on this one. `typeof Deno`, `typeof Bun`, `'Deno' in globalThis`, `process.versions.deno`, `process.versions.bun` and `navigator.userAgent` tests are read, in an `if`, `?:`, `&&` or guard clause and in the `else` branch, so `else if (process.versions?.bun) …` chains are followed. Everything such code uses is guarded, an API that exists and throws included.
- A `try` block whose `catch` does not throw again guards the APIs the target lacks that it uses. `await import()` counts; functions defined in the block and an `import()` nothing awaits do not.
- A helper in the same file that only returns a check (`const isDeno = () => typeof Deno !== 'undefined'`, `function hasWatch() { return !!fs.watch; }`), and a `const` that holds one, stand in for the check they hold.
- Only the exports a project imports are checked. A function that only an unused export uses, such as one `fs.watch` helper in a utility library, no longer produces a finding. Modules that are imported as a namespace, with `import()` or `require()`, or that are CommonJS are still checked in full, and so is build output. A module that runs code when it loads keeps that code and what it uses, and drops its unused exports.
- `process.env.NODE_ENV` is a constant, as in the platform's production build. The default is `production` on `workerd`, `netlify-edge` and `vercel-edge`, and not fixed on `bun`, `deno` and `deno-deploy`, which set none. The report names the value it used. A branch the comparison rules out is not checked and an `import` or `require` in it is not followed, so React's development build and its `MessageChannel` are no longer reported on a Next.js middleware. Set `env: { NODE_ENV: 'development' }` to check the development build.
- `edgefit package <spec>` checks a published package, a directory or a tarball: it installs the package with `--ignore-scripts`, then checks each `exports` subpath with every export used, per target. `--badge` writes a static SVG badge, and `checkPackage()` is in the JavaScript API.
- A package compatibility table, built weekly by the new Package table workflow from `table/packages.json`, with badges and a page in the docs, and a guide to what a pass means.
- A `netlify-edge` target checks Netlify Edge Functions against the Deno data, resolving packages with `node` as `@netlify/edge-bundler` does, with Web APIs from runtime-compat-data's `netlify` column. It reads `netlify.toml` (`[[edge_functions]]`, `build.edge_functions`) to find the entry, and takes a `netlify.configFile` option. The Deno version is the minimum `@netlify/edge-bundler` requires (2.4.2). No blocked APIs are documented, so its override layer is empty and it is left out of `compare`.
- An experimental `vercel-edge` target checks code against Vercel's Edge runtime as its documentation describes it. Vercel publishes no compatibility dump, so the Node baseline is cut down to the five documented modules (`async_hooks` as `AsyncLocalStorage` only, `events`, `buffer`, `assert`, and `util` as `promisify`, `callbackify` and `types`), `Buffer`, `process.env` and the documented Web APIs. `eval`, `WebAssembly.compile` and `new Function(string)` are reported as unsupported, and `typeof EdgeRuntime` guards are understood. It resolves packages with the `edge-light` condition, uses `middleware.ts` as the entry unless it sets `runtime: 'nodejs'`, and is left out of `compare`. Calls of the `Function` constructor with code are reported. Results describe the documentation, not production; `require` calls are not checked.
- The weekly probe checks the two new platforms. A `netlify-edge` job compares the Deno range of `@netlify/edge-bundler` and a hash of the Netlify docs sections the data rests on, and a `netlify-min` run looks up every baseline API in the oldest Deno Netlify supports. A `vercel-edge` job parses Vercel's Edge Runtime page and compares it, and the globals of `@edge-runtime/vm`, with the data. Findings join the data drift issue.
- `typeof Netlify` and `typeof EdgeRuntime` checks are understood, including `typeof EdgeRuntime !== 'string'`, the form Vercel documents: a runtime marker now has a known type, so a check against it means the runtime is there or not. `process.env.NEXT_RUNTIME` compared with `'edge'` or `'nodejs'` is a check for Vercel's Edge runtime. A target can now be several runtimes at once, so Netlify Edge Functions count as both Deno and Netlify: code behind `typeof Deno` or `typeof Netlify` is checked there, and code behind a check that Netlify is absent is not.
- The `vercel-edge` module lists now have exact members, read from `NativeModuleMap` in Next.js's edge sandbox and in `@vercel/node`'s dev server, which list them identically: `util.format`, `util.inherits` and `async_hooks.AsyncResource` are no longer false errors, and `buffer.Blob`, `events.getEventListeners` and `assert.partialDeepStrictEqual` are no longer false passes. The weekly job reads both files and reports member drift.
- On `vercel-edge`, importing a Node.js module Vercel lacks is not reported, only reading from it. Next.js replaces such a module with a stand-in that throws when it is used, so a library that imports `node:fs` and only uses it behind `process.env.NEXT_RUNTIME === 'nodejs'` no longer gets a false error on its import line. A named import counts where it is used. The weekly Vercel check also reads Next's own list of kept modules and whether the stand-in still exists.
- Sample apps: Hono as a Netlify Edge Function and as Vercel Routing Middleware, and the known-bad app on both platforms.

### Changed

- The message for a module that is not native at the project's compatibility date no longer ends with what to set. That is now the finding's `suggestion`.
- The probe no longer calls `process.default.abort` (the `default` mirror of a module hid it from the rule that keeps `process.abort` from being called), and its runner ignores rejections nothing holds.
- The GitHub Action's warning about a base commit it could not check now says to build in `install-command` when the entry is build output, and the action docs explain why the base needs its own build.

## 0.4.0

The GitHub Action installs the published package, and the text report is easier to read with pnpm.

### Changed

- The GitHub Action installs the published `edgefit` package instead of building itself, so it no longer needs pnpm or corepack. It runs the version its tag was released with, verifies the signature and provenance with `npm audit signatures`, and has new inputs `edgefit-version` and `edgefit-package`. `edgefit-version: source` keeps the old build for one release.
- The text report shows a package installed by pnpm as `node_modules/<package>/...` instead of its path in the `.pnpm` store. The JSON report and GitHub annotations keep the real file path.

## 0.3.2

The GitHub Action works outside pull requests.

### Fixed

- The GitHub Action no longer fails on events other than `pull_request`. On a `push` it compares with the commit before the push, and on a manual or scheduled run, or a push that creates a branch, every finding counts as new. Only pull requests get a comment; every event gets annotations and a job summary.

## 0.3.1

A fix for false errors on projects without `nodejs_compat`, and documentation.

### Fixed

- `const { process } = globalThis` is no longer reported as a use of `process`. Only the places the name is used count, and a use after a check such as `process !== void 0` is guarded. This removes the `node:process needs the nodejs_compat flag` error that Hono's `color.js` produced in a project without `nodejs_compat`.
- `void 0` counts as `undefined` in checks like `x !== void 0`, which is how minified code writes them.
- An API a missing `nodejs_compat` flag leaves undefined (`process`, `Buffer`, `global`, and Node modules) counts as absent, so code that checks for it first is reported as guarded instead of failing the check. An import of a Node module without the flag still fails.

### Documentation

- A [status page](https://edgefit.kitdev.space/guide/status) lists the runtime versions in the data and how current they are. The [limitations](https://edgefit.kitdev.space/guide/limitations) page now covers the age of the data, assumed settings, which build outputs are tested and more.
- The GitHub Action examples use `@v0`. It follows the newest 0.x release, and the page says how to pin an exact release or a commit SHA.

## 0.3.0

The data now describes the newest workerd, Bun and Deno, and the project keeps itself honest about it.

### Added

- `edgefit --version` and `-v` print the installed version.

### Data

- The compatibility data now describes workerd 1.20260929.1, Bun 1.4.2 and Deno 2.9.7 (it was workerd 1.20260424.1, Bun 1.3.13 and Deno 2.7.13). The workerd compatibility date is 2026-09-29. The provider's repository has no newer dumps, so the three were regenerated with its own scripts; the Node baseline is unchanged.
- Bun now implements most of `node:inspector`, `node:v8`'s heap and GC functions, `vm.measureMemory`, `worker_threads.markAsUntransferable` and `node:test`'s `mock`, so those are no longer reported as unsupported. Deno now implements the `node:test` hooks, `mock.timers`, `v8.GCProfiler`, `v8.promiseHooks`, `v8.queryObjects`, `v8.startupSnapshot`, `v8.setFlagsFromString` and several `worker_threads` functions, and has `navigator.locks`.
- workerd: `net.Server` can listen on a port the platform declares, so it is a mismatch rather than unsupported. `inspector.open`, `close`, `url` and `waitForDebugger` do nothing instead of throwing, so they are reported as mocked. `vm`, `v8` and `dns` functions that were reported as throwing still do.

### Project

- A weekly check compares the pinned data with the newest runtime releases and keeps one issue up to date with what changed. A separate workflow regenerates the runtime dumps on Linux for a data bump, and the contributing docs have a runbook for both.

## 0.2.0

Fewer false errors and less noise on real projects.

### Fewer false findings

- Usages of an API the target lacks, in code that only runs when the API exists (`if (x.y)`, `typeof x.y`, `'y' in x`, `x.y?.()`, `x.y && x.y()` and guard clauses such as `if (!x.y) throw`), are reported as guarded. They do not fail a check: the text report counts them, `--verbose` lists them, and JSON has them under `guarded`. An API that exists and throws stays a finding, whatever checks come before it.
- A value that is only tested or compared with `undefined` is no longer counted as a use, and `typeof x[key]` is a check for a member, so its computed key is no longer reported as unknown.
- `import(name)` and `require(name)` are resolved when `name` is a `const` holding a plain string, so they are no longer reported as computed. This removes the `import(<expression>)` warning Hono's `color.js` produced.
- Symbol keys (`x[Symbol.iterator]`) and the global object on its own (`export { root }` after `const root = globalThis`) are no longer reported as unknown.

### Less noise

- `unknown` warnings are folded into one line per package in the text report, with a count for each API. `--verbose` lists them in full, and the JSON report and the summary are unchanged.

### Build output

- Build output without sourcemaps is attributed to packages through its `//#region` markers, so findings in a Nitro `_libs/` chunk name the package (for example `jose`) instead of `your code`, and `ignore` rules with `package` match. Locations still point into the build output.
- An entry inside a Nitro build output (a `nitro.json` beside it) is scanned as build output without `--built`.

### Wrangler settings

- The wrangler config that `.wrangler/deploy/config.json` points to is used when present, as wrangler does. A Nitro 3 build, which writes no config in the project root, now gets its entry, compatibility date and flags without `--entry`.
- `main` is read relative to the wrangler config it is written in, so it is right for a config outside the project root.
- The report says when the compatibility date or flags were assumed from the data because there is no wrangler config (or it has no `compatibility_date`), and how to set them.
- A wrangler config without `compatibility_flags` now enables no flags, as on Workers, instead of borrowing `nodejs_compat` from the data. Node built-ins are reported as unavailable for such a project, unless its date is 2026-08-04 or later. This can add findings for projects that relied on the old fallback.

## 0.1.0

- Initial release.
