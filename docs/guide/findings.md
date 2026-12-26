---
description: 'How to read an edgefit finding: the API, the package, the file, the import chain, the category, the suggested fix, guarded usages and clean runs.'
---

# Reading findings

A finding is one API, used in one package, that the target does not fully support.

## Anatomy of a finding

```
error    unsupported  node:fs.watch  (workerd)
       file watching is not implemented; throws ERR_UNSUPPORTED_OPERATION
       chokidar@4.0.1  node_modules/chokidar/index.js:5:13
       via src/index.ts > src/dev/reload.ts > chokidar
       see https://github.com/cloudflare/workerd/tree/v1.20261217.1/src/node/internal/internal_fs_callback.ts
```

| Line                              | What it tells you                                                                                             |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `error unsupported node:fs.watch` | Level, category and the API                                                                                   |
| second line                       | What goes wrong on this target                                                                                |
| `chokidar@4.0.1 …:5:13`           | The package that owns the code, and the first place it uses the API. `your code` for your own files           |
| `via …`                           | The import chain from your entry point                                                                        |
| `see …`                           | The source of the result: the runtime source for a curated entry, the TypeScript declaration for a DOM global |

When a package uses the same API in several places, the report shows the first one and adds `(+3 more)`. The JSON report lists them all under `otherLocations`.

## Categories

| Category      | Meaning                                                                    | Default level |
| ------------- | -------------------------------------------------------------------------- | ------------- |
| `unsupported` | The API does not exist on the target, or exists but throws when called     | error         |
| `mocked`      | The API is a stub that may do nothing, or a polyfill injected by the build | error         |
| `mismatch`    | The API exists, but its shape differs from Node, or some options throw     | warning       |
| `web`         | A Web API is missing on the target according to runtime-compat-data        | warning       |
| `unknown`     | Static analysis could not tell                                             | warning       |

The Node data can lack a member, such as `navigator.locks.zzz`. When the Web API data does not list the member or an API above it, the member gets the result of the closest API above it that the Node data lists. This happens when the target lacks that API, or has it with another type. The detail line then starts with `is below an API that`, for example `is below an API that does not exist on the target`. A member below the point where the Node data stops also gets the result of the API above it. There, the Node data wins over the Web API data. When the target has that API, the Node data gives no finding for the member, but a curated entry or the Web API data can still give one.

### unsupported

The clearest case. Either the module or member is not there, or it is there and throws, for example `ERR_METHOD_NOT_IMPLEMENTED`. Code that reaches it will fail.

An import of a module that only one runtime has is also `unsupported` on the targets that lack it. Only Workers has `cloudflare:*`, and only Bun has `bun` and `bun:*`. The api of the finding is the module, such as `bun:sqlite`, so an `ignore` rule uses that name. An import that is used only as a type gives no finding. A package in `node_modules` named `bun` is resolved as any package is. edgefit does not check the members of these modules. For the guards of such a load, see [Modules of one runtime](#modules-of-one-runtime).

On Workers, a [call that is not allowed in global scope](/targets/workerd#calls-in-global-scope), such as `crypto.randomUUID()` at the top of a module, is also `unsupported`: the Worker does not start. The same call in a handler is supported. See [what edgefit does not see](/guide/limitations#calls-in-global-scope). The reverse also happens: [code from a string or from bytes](/targets/workerd#code-from-a-string-or-from-bytes), such as `eval`, works as a module loads and fails in a request.

A reachable native addon (a `.node` file) is also `unsupported` on Workers, Vercel Edge, Netlify Edge and Deno Deploy. The finding shows the import chain to the addon. edgefit does not look inside the addon. Bun and Deno load native addons, so they give no finding. To ignore one, use an `ignore` rule with its `api`, which is `native addon <file>.node`.

A package that loads its addon through a loader (`node-gyp-build`, `bindings`, `node-pre-gyp`, or a platform package that ships a `.node` file) gets the same finding, with the api `native addon <package>`. edgefit reads the manifest of each package to find these: `gypfile`, `binary`, an install script that runs `node-gyp`, `prebuild-install`, `node-pre-gyp`, `node-gyp-build` or `cargo-cp-artifact`, or a dependency on a known loader. The computed `require` in such a loader is not reported as `unknown`.

A read of a file that a package ships is also `unsupported` on Workers and Netlify Edge, where the deployed code is the bundle and holds no other file of the package. An example is `fs.readFileSync(path.join(__dirname, 'style.css'))`, which `jsdom` runs as it loads. The api of the finding is the read with `(<package file>)` after it, such as `node:fs.readFileSync(<package file>)`. A read counts when it is `fs.readFileSync`, `fs.readFile`, `fs.createReadStream`, `fs.promises.readFile` or `readFile` of `node:fs/promises`, and its path is built from where the file is: `__dirname`, `__filename`, `import.meta.url`, `import.meta.dirname` or `import.meta.filename`. The path may be one of these, a `+` or a template literal that starts with one, `path.join` of one with any other parts, `path.resolve` of one with relative strings in quotes, `new URL('x', import.meta.url)` with a relative string in quotes (not one that starts with `/` or a scheme such as `file:`), `fileURLToPath` of such a URL, or a `const` that holds one of these. Any other path, such as one that the user passes, is a read of the user's files and gives no finding. `fs.existsSync` gives `false` for a missing file and does not throw, so it is not reported. A `try` whose `catch` does not throw again guards the read, as for any other `unsupported` finding. On Vercel Edge, `node:fs` itself is missing, so the finding for the API covers the read. Bun, Deno and Deno Deploy run the code next to its package files, so they give no finding.

### mocked

The API exists and does not throw, but it does not do its job. On Workers, `dgram` sockets accept calls and never send anything. On Bun, `async_hooks.createHook` returns a hook whose `init` runs only for `process.nextTick` callbacks, and whose other callbacks never run. These are errors by default because they fail silently, which is worse than failing loudly.

On workerd, a Node module that is not native at your compatibility date is also reported as `mocked`, because wrangler replaces it with an [unenv](https://github.com/unjs/unenv) polyfill. In [built output mode](/guide/built-output), polyfills the build bundled are reported the same way.

### mismatch

The API exists but differs from Node: a missing property, a different arity, a different type, or an option that throws. It may be fine for your use. Check the detail line.

Some APIs fail only for some options. When the data names those options, a call is a finding only when it passes one of them in an object literal, or in a local variable that holds an object literal and is not set again. edgefit reads the last argument that is an object, and counts a key only when its value is always defined. When code changes that object after it is made, as in `options.key = value`, `delete options.key`, `Object.assign(options, more)` or a method that changes it such as `options.list.push(x)`, edgefit reads no keys of it. A call of a name imported with `import { name }` gets the finding at the call. See [Options that are not known](/guide/limitations#options-that-are-not-known) for the calls that edgefit cannot read.

### web

A Web API global or member, such as `FileReader` or `navigator.gpu`, is missing according to [runtime-compat-data](https://www.npmjs.com/package/runtime-compat-data). That data is generated automatically and is not always accurate, so it gets its own category at warning level. Where the Node compatibility matrix has measured the API directly, the matrix wins and the finding is `unsupported` instead.

A feature check such as `if ('gpu' in navigator)` is not reported for `navigator.gpu`. It is a use of `navigator`, so a target that lacks `navigator`, such as `vercel-edge`, reports `navigator` as `unsupported`.

### unknown

edgefit could not determine what is used. Typical causes:

- `require(name)` or `import(name)` with a computed module name. One case is read: a call that a `try` block catches, with a name that is a conditional expression of strings. See [Try blocks](#try-blocks)
- computed member access on a module that has unsupported members, such as `fs[method]`
- a module that the compatibility data does not list. An exception: the curated data can record that the module loads. A member of such a module is still not covered, unless another entry covers it
- a `jsr:` import, or, on `deno`, `deno-deploy` and `netlify-edge`, an import from a URL such as `https://esm.sh/x`. Other targets [do not load it](/guide/limitations#jsr-packages-and-modules-from-a-url)
- an import of an optional peer dependency that is not installed. Edgefit does not install peers, so what the peer provides is not checked
- a `require('module')` inside a function when the module is not installed. The finding names the module and the call location. A top-level load of a missing module still stops the check

A `require()` or `import()` of a name that the user of the code gives, such as a parameter, is not an `unknown` finding. It is a note, because the code does not choose the module. See [packages](/guide/packages#modules-that-the-user-names). An `unknown` finding is only reported when the access could reach something unsupported. Computed access on a module that is fully supported on the target is not reported. An API that fails only for some options does not count, see [Options that are not known](/guide/limitations#options-that-are-not-known). An API that the generated data lists as missing or as a different type does not count either when the curated data marks it as supported.

Symbol keys such as `x[Symbol.iterator]` are never reported, since a symbol cannot name an API. The global object on its own (`globalThis`, `self`) is not reported either, and neither is `globalThis['crypto']`, which is read like `globalThis.crypto`. A computed write to the global object, as in `globalThis[key] = value`, is not reported, because it does not read an API. A computed read with a fallback, as in `globalThis[key] || Fallback` or `globalThis[key] ?? Fallback`, is not reported either, because the code works when the global is missing. The same holds when the read is the value of `x = globalThis[key]` or `let x = globalThis[key]` and the next statement is `if (typeof x !== 'function') x = Fallback;`, `if (!x) x = Fallback;` or `if (x == null) x = Fallback;`.

A computed read that a function only returns is not an `unknown` finding. Examples are `return globalThis[key]` and `key => globalThis[key]`. The function does not use the value, and edgefit does not follow the value into the code that calls the function, see [Only some guards are understood](/guide/limitations#only-some-guards-are-understood). A read that the function uses in any other way stays `unknown`. Examples are a call, `new`, `await`, an argument of a call, and an assignment to a name. An assignment is not reported when a check follows, as described above.

A key that is a parameter of a function of the file is each string that the calls pass, when the function is only called by name, every call passes the argument, and edgefit knows each argument. An argument can be a string, a name that holds known strings, or a member of each object of a known list, as in `map[i].name`. A function that is exported, passed on, or called with an unknown value keeps the key as `unknown`. The parameter of a method of a class is read too, from its one call, see [Signal handlers](#signal-handlers).

A key from a loop over a list is a key that the object has, when the list is a `const` made by `.filter` with a test `name in obj`, as in `Object.entries(x).filter(([name]) => name in obj)`, and the loop reads `obj[name]` on the same binding of `obj`. The read cannot use an API that the target lacks, so it is not reported as `unknown`. A negated test, a test of another object, a loop that writes the name, and a `let` list keep the key as `unknown`.

A key from a list that a function of another file keeps by presence names a global that the target has, so a read of it on the global object is guarded. The shape is that of the package `available-typed-arrays`: a file whose only export is `module.exports = function () { ... }` with no parameters, where the function declares `var out = []`, loops `for (var i = 0; i < list.length; i++)` over a list that the file loads once with `require` (see [Only some guards are understood](/guide/limitations#only-some-guards-are-understood)), keeps `list[i]` with `out[out.length] = list[i]` or `out.push(list[i])` only when `typeof g[list[i]] === 'function'`, and returns `out`. `g` is the global object or a name that holds it. A file that calls the function with no arguments, as in `forEach(available(), name => new g[name]())`, reads each string of the list as a key, and a read `g[name]` or `g[list[i]]` of one of them is guarded where the global is missing. A global that the target has but mocks is still reported. A call of the read in place, as in `g[name]()`, a read of a member of it, and a name that the callback writes keep the finding, as for an `in` test. A test of another type, another statement in the function, a list that the file names anywhere else, and a call with arguments leave the key `unknown`.

A key that is an imported name is the string that the imported file exports as a `const`: `export const key = 'text'`, a join of such strings, or `export { key }`. A re-export of the name (`export { key } from`, or an import that is exported again) is followed. `export let`, `export * from` and a string that the file builds from its own imports keep the key as `unknown`.

By default the `unknown` warnings are folded into one line per package, because there are often many and they rarely need action:

```
warning  unknown  jose@6.2.12  1 access that cannot be checked: globalThis[<expression>] (1)
       Run with --verbose for the locations.
```

`--verbose` lists each one with its location and chain. The JSON report always has every finding, and the summary still counts them as warnings. An `unknown` you turned into an error with `levels` is listed in full.

## Suggested fixes

When edgefit knows what to do about a finding, it says so under it:

```
error    unsupported  node:child_process.spawn  (workerd)
       every child_process function throws ERR_METHOD_NOT_IMPLEMENTED; Workers cannot spawn processes
       cross-spawn@7.0.6  node_modules/cross-spawn/index.js:12:24
       fix: cross-spawn starts child processes, which Workers cannot do. Do that work outside the Worker, at build time or in a service the Worker calls with fetch.
            https://github.com/cloudflare/workerd/blob/v1.20261217.1/src/node/child_process.ts
```

Two kinds of fix exist:

- **A setting.** When a config change makes the finding go away, the fix gives the exact value: `Add nodejs_compat to compatibility_flags`, or `Set compatibility_date to 2025-09-15 or later, or add the enable_nodejs_fs_module flag`. The JSON report has it as `setting`, with a `name` and a `value`.
- **A reviewed fix.** A curated list maps packages and APIs to what to do, each with a link to the evidence. Anyone can [add or correct an entry](/contributing/suggestions).

A finding has at most one fix, and a setting wins over a reviewed fix. Most findings have none, since edgefit only suggests what it can source. Guarded usages and `unknown` warnings never do.

## Guarded usages

Code often checks for an API before it uses it:

```js
if (typeof subtle.getPublicKey != 'function') {
  throw new TypeError('the key must be extractable');
}
await subtle.getPublicKey(key, []);
```

When the target does not have the API, or the data does not cover it, a usage that only runs after such a check is a guarded finding. An API that the data does not cover is then not an `unknown` warning. It is left out of the list and does not fail a check. The report counts them (`1 guarded usage hidden`), and `--verbose` lists them. In JSON they are under `guarded`, next to `findings`.

A use of an API that the data does not cover, outside a check, such as `const s = v8.startupSnapshot`, is still an `unknown` warning, also when the code uses a member of it after a check. A use of the module itself, such as its import, is the exception: when the code uses the module's members only after a check, edgefit does not report the module. It is not a guarded finding either, so the report does not count it.

A check does not protect an API that exists and throws or does nothing, such as `fs.watch` on Workers, because the check passes and the call still fails. Those stay findings, and so do `mocked` and `mismatch` results. Code that does not run at all on the target is the exception, see [Runtime checks](#runtime-checks), [Signal handlers](#signal-handlers) and [Functions sent to a browser page](#functions-sent-to-a-browser-page).

### Checks for an API

These checks are understood:

- `if (x.y)`, `typeof x.y === 'function'`, `x.y !== undefined` and `'y' in x`, for the code they protect. `x.y` as the test of a `while`, `do` or `for` loop is a check too, as in `while (x.y) …`
- `x.y && x.y()`, `!x.y || x.y()` and `x.y ? x.y() : fallback`
- `x.y` in any place of an `&&` or `||` chain that is the test of an `if`, a loop or `?:`, or the operand of `!`, such as `if (a && x.y && b)`
- `x.y?.()`, and `if (x.y?.z)` or `if (x.y?.z?.())`, which also protect `x.y`. `x.y?.()` protects only the call itself: a use of its result that throws on `undefined`, such as destructuring it, `new`, calling it, `for … of`, a spread into a list or a call, or a member read after the chain, as in `(x.y?.()).z`, stays a finding
- a guard clause such as `if (!x.y) throw …`, `return`, `break` or `continue`, for the rest of the block

A guard clause at the top level of a `try` block also protects the code after the `try` statement. This holds when the `catch` has a `return`, `throw`, `break` or `continue` at its top level. Then the code after the `try` runs only when the block ended without an error or a jump. So the test of the clause was false:

```js
export function config() {
  try {
    if (!globalThis.FileList) return false;
  } catch (_) {
    return false;
  }
  return globalThis.FileList.prototype; // guarded
}
```

The clause does not protect the code after the `try` in these cases:

- The `catch` has no jump at its top level, as in `catch (_) { log(_); }`, `catch (_) { if (a) return; else throw _; }` or `catch (_) { process.exit(1); }`. The code after the `try` can then run after an error. The error can come from the test of the clause or from code before it.
- The `try` has a `finally` block.
- The clause is in a nested block, in a branch or in a function. It then protects the rest of that block only. A `try` inside a `try` is the exception: the code after the outer `try` is protected when both `catch` blocks have a jump at their top level.

This holds for each check that a guard clause understands, such as `typeof Deno === 'undefined'`.

A minifier writes `typeof x.y === 'undefined'` as `typeof x.y > "u"`. It writes `typeof x.y !== 'undefined'` as `typeof x.y < "u"`. edgefit reads both as the long form. It reads them with the sides swapped too: `"u" < typeof x.y` means `=== 'undefined'`, and `"u" > typeof x.y` means `!== 'undefined'`.

`'y' in x` throws when `x` is missing, so it is a use of `x`. It is still a check for `x.y`. edgefit does not report the global object itself (`globalThis`, `self` or `global`), so `'X' in globalThis` is only a check.

A read that is an operand of `||` or `??` is a check too, as in `const f = util.getCallSites ?? util.getCallSite`. A member that the target lacks gives no finding, because it gives `undefined` and the operator moves on. A member that exists and throws is still a finding, because the value goes on. The right operand counts when the left one is an API too. A value that is called in place, such as `(x.y || z)()`, is a use.

A read with `?.`, such as `x?.y`, gives `undefined` when `x` is missing, so it is a check. These uses are the exception. They throw a TypeError for `undefined`, so they are uses, the same as without `?.`:

- `new (x?.y)()` and `class extends (x?.y)`
- a tag, as in ``(x?.y)`text` ``
- the right side of `instanceof` or `in`
- destructuring, as in `const { a } = x?.y`, and a default that is destructured, as in `{ a } = x?.y`
- a spread into an array or into the arguments of a call, `new` or `super`
- `for (const v of x?.y)` and `yield* x?.y`

A call, as in `x?.y()`, is also a use: it throws when `x` exists but has no `y`.

A compiler can write `x.y?.z` and `x.y ?? z` in another form when the code is compiled for ES2019 or older. edgefit reads that output as the source, so it is the same check. TypeScript, Babel and esbuild write `(_a = x.y) == null ? void 0 : _a.z`, `(_a = x.y) === null || _a === void 0 ? void 0 : _a.z`, `(_a = x.y) != null ? _a : z` and `(_a = x.y) !== null && _a !== void 0 ? _a : z`. A minified test is `(_a = x.y) != null && _a.z`.

A minified statement is `(_a = x.y) == null || _a.z;`. It can also have two strict compares: `(_a = x.y) === null || _a === void 0 || _a.z;`. This `||` gives `true` when `x.y` is missing, but `x.y?.z` gives `undefined`. So edgefit reads it as `x.y?.z` in these places only: a statement, an item of a list joined with commas that is not the last item, the operand of `void`, and the init and the update of a `for` loop. It also reads it as `x.y?.z` as the last item of such a list, as the right side of `&&`, `||` or `??`, and as a branch of `?:`, when the expression around it is in one of these places. In any other place, the read of `x.y` stays a use. Examples are a declaration, a `return`, an argument, a test, and the body of an arrow function that has no braces. Then the rule for a `?.` after a global applies to the chain, as it does to the source, see [Checks for a global](#checks-for-a-global).

A chain can have a `?.` after a call, as in `x.y?.z()?.w`. It can also have an optional call after a member, as in `x.y?.z?.()`. A compiler writes a temp for the value of the first part, as in `(_b = (_a = x.y) == null ? void 0 : _a.z()) == null ? void 0 : _b.w` and `(_b = (_a = x.y) == null ? void 0 : _a.z) == null ? void 0 : _b.call(_a)`. edgefit reads each of them as one chain, so the rule for a `?.` after a global applies, see [Checks for a global](#checks-for-a-global). A parenthesis in the source still ends the chain, as in `(x.y?.z()).w?.()`.

A minifier writes the statement `x.y ?? z()` as `(_a = x.y) != null || z()`. edgefit reads it as `x.y ?? z()` in the places listed above where the value is dropped. It does not read it when `z()` uses `_a`, because the fallback of `x.y ?? z()` cannot use `_a`. A minifier writes `n ?? x.y?.z` as the flat `n != null || (_a = x.y) == null || _a.z`. edgefit reads it as `n != null || x.y?.z` in the same places. It does not read a flat `||` that has a second test `!= null`, as in `n != null || (_a = x.y) != null || z()`. There the read of `x.y` stays a use.

A compiler writes `delete x.y?.z` as `(_a = x.y) == null ? true : delete _a.z`. A minifier writes `!0` for `true`, or writes the form `(_a = x.y) == null || delete _a.z`. edgefit reads all of them as `delete x.y?.z`, in every place, because `true` is also the value of `delete x.y?.z` when `x.y` is missing. It does not read the flat `||` of a minifier, as in `n != null || (_a = x.y) == null || delete _a.z`. There the read of `x.y` stays a use.

A call `x.y?.()` is `_a.call(x)`, and `(x.y?.z)()` is `(…).call(_a)`. A strict compare alone, as in `(_a = x.y) === null ? void 0 : _a.z` or `(_a = x.y) === null || _a.z;`, is not read as `x.y?.z`, because it lets `undefined` through. For the same reason, `x !== null` is not a check that `x` exists, and `x === null ? void 0 : x.y` does not guard the read of `x.y`. A chain on a plain name has no temp, as in `x == null ? void 0 : x.y`. Its compare is a check like any other, with one exception. The exception is a statement that is only a read of a member of the chain, or a direct call of the chain, as in `(x == null ? void 0 : x.y).z;` or `(x == null ? void 0 : x.y)();`. More reads and direct calls can follow, as in `(x == null ? void 0 : x.y).z.w();`. Such a statement throws when `x` is missing. So edgefit reads it as `(x?.y).z;`, and the read is a use. A statement that is a list of such reads joined with commas, as minified code writes it, counts too. The chain must be one or more reads of `x` with fixed names, such as `x.y`, `x.y.z` or `x['y']`. Each compiled form of the compare counts, such as `x == null ? void 0 : …`, `x === null || x === void 0 ? void 0 : …` or `x != null ? … : void 0`. These keep the compare as a check:

- a read in a declaration, a `return`, an argument, a test or a longer expression
- a read with `?.` or with a key that is not a fixed name, as in `(x == null ? void 0 : x.y)?.z` or `(x == null ? void 0 : x.y)[k]`
- a call through `.call`, `.apply` or `.bind`, a `new`, and destructuring
- a chain with a call inside, as in `(x == null ? void 0 : x.y()).z;`
- the forms `x != null && x.y` and `x == null || x.y`, which code also has when nobody compiled it

A check only covers the API it names, and anything below it. `if (fs.watchFile)` does not guard `fs.watch`.

### Try blocks

Using an API the target lacks throws, and a `try` block whose `catch` does not throw again stops that:

```js
try {
  const { DatabaseSync } = require('node:sqlite');
  return new DatabaseSync(path);
} catch {
  return openFallback(path);
}
```

Usages in the `try` block are guarded, for the APIs the target lacks and for the APIs that exist and throw, because the `catch` takes the error of both. A check does not do the second. A promise that nothing awaits is not guarded, because a rejection does not reach the `catch`. The data does not say which API gives a promise, so edgefit reads the name: a path with `promises` or `subtle` in it, and `WebAssembly.compile`, `WebAssembly.compileStreaming`, `WebAssembly.instantiate`, `WebAssembly.instantiateStreaming`, `fetch`, `fs.openAsBlob` and `events.once`. These are not guarded:

- a `try` with no `catch`, or a `catch` that throws again, even only on some errors. A `catch` that throws again only when `error.code` is not the code of a missing module guards the load of that module. On a target that lacks the whole module, it also guards the members of the module that the rest of the block reads, because the load throws before they run. On a target that has the module, a missing member stays a finding, because its error is not the one that the `catch` stops. Node.js gives `ERR_UNKNOWN_BUILTIN_MODULE` for a name with the `node:` prefix. Without the prefix, it gives `MODULE_NOT_FOUND` for `require()` and `ERR_MODULE_NOT_FOUND` for `import()`. Another API in the same block stays unguarded
- the `catch` and `finally` blocks themselves
- a function defined in the block, which may run after the block has ended, and a class body
- an `import()` that nothing awaits, since its error does not reach the block. `await import(…)` does

A call that the target's data says always throws ends the rest of its block, when a `try` around it has a `catch` that does not throw again. The `catch` takes over at the call, so the code after it in the same block never runs on that target. This includes a function that the code creates there:

```js
try {
  if (typeof module.registerHooks === 'function') {
    module.registerHooks(hooks); // throws ERR_METHOD_NOT_IMPLEMENTED on workerd
    const compile = module.Module.prototype._compile;
    module.Module.prototype._compile = function (...args) {
      return compile.apply(this, args);
    };
  }
} catch {
  return;
}
```

On workerd, `module.registerHooks` throws, so the uses below it are guarded. On a target where the call returns, they are findings as before. The call must be a statement of its own, `await` of a call, or the value of a declaration. A call through `call` or `apply` counts as a call of the function. A call that a condition or `?.` can skip does not end the block, and neither does a call in a nested block, for the code after that block, a call of a promise API that nothing awaits, which rejects later, or a call that throws only with some options. A function declaration after the call is not covered, because it is hoisted and can run before the call. When the `catch` has a `return`, `throw`, `break` or `continue` at its top level, the code after the `try` statement is covered too, since it runs only when the block ended.

A guard clause at the top level of a `try` block protects the code after the `try`, see [Checks for an API](#checks-for-an-api).

A `require()` or an `import()` in a `try` block that guards can name its module with a conditional expression of strings, such as `require(flag ? 'a' : 'b')`. The `import()` must follow `await` directly. A `const` can hold the expression, but a `let` or a `var` cannot. Each branch can be a string, a `const` that holds a string, or strings that a template literal or a `+` joins. A branch can also be `undefined`, `null` or `void 0`, which loads nothing. When every branch is one of these, edgefit reads one `require()` or `import()` for each string, and it does not report `require(<expression>)` or `import(<expression>)`. A Node.js module that a string names is then reported by name, as for a plain call. A test such as `typeof Deno !== 'undefined'` limits its branch to that runtime, as in an `if`. See [Runtime checks](#runtime-checks). Edgefit does not read the code of a package that a string names when a `const` holds the expression or `createRequire` makes the call. It does not read it for a `const` that holds one string either.

Edgefit reports the call as before when one branch is something else, such as a variable or a call, when only `undefined` and `null` are left, when the `catch` throws again, and when no `try` block guards the call. An unguarded `require` is `unknown`, and it is an error on `vercel-edge`.

### Polyfills

Code can set a global only when the global is missing, as in `globalThis.x ??= value`. This is a polyfill store. The value does not run on a target that has the global and whose data marks it as supported, so the value is guarded on that target:

```js
import crypto from 'node:crypto';
import fs from 'node:fs';

globalThis.crypto ??= crypto; // Guarded on Workers, which have `crypto`
globalThis.fetch ??= () => fs.watch('.'); // Guarded on Workers, which have `fetch`
```

The guard applies to:

- a module that the store keeps
- each API and native addon in the value
- the code of a local function that only the store names, see [Functions that only checked code uses](#functions-that-only-checked-code-uses)

A store in the value of another store is guarded on a target that has either global, since then one of the two stores never runs. So `globalThis.crypto ??= { x: (globalThis.Bun ??= crypto) }` is guarded on Workers, which have `crypto`.

The forms are `??=`, `||=`, and an assignment after a check such as `if (!globalThis.crypto)`. The global object must be `globalThis`, `self` or `global` by its own name, or a `const` declared as `const g = globalThis` (or `self` or `global`). A store through a `let` or `var` alias, such as `let g = globalThis; g.fetch ??= value`, does not count. A `const` that copies such an alias does not count either.

The value stays a finding when:

- the target lacks the global, or its data marks the global as mocked or not supported, because the store runs
- the store has no check, such as `globalThis.fetch = fs.watch('.')`, or it uses `&&=`
- the global is `undefined` or `NaN`. `undefined` is nullish and has the type `undefined`, so each value test sees it as missing. `NaN` is falsy, so `||=` and `if (!globalThis.NaN)` see it as missing. `globalThis.NaN ??= value` stays guarded, because `NaN` is not `null` or `undefined`
- earlier code in the file sets the global to a value that may be nullish, as in `globalThis.fetch = undefined; globalThis.fetch ??= value`. Then the global can be missing on any target, so the store runs. A value that is a function, an arrow, a class, an object or an array literal, a `new` expression, a literal that is not `null` or `undefined` or the name of a function of the file keeps the guard, and so does another polyfill store. A write in a function that the file holds before the store counts too, since the function may run first. A write after the store does not. The same goes for the other checks that the global is missing: the right side of `globalThis.fetch ?? value` or `globalThis.fetch || value`, the code behind `if (!globalThis.fetch)`, and the `else` of `if (globalThis.fetch)`

### Runtime checks

Code that only runs on another runtime is never reached on this one, so everything it uses is guarded, an API that exists and throws included:

```js
if (typeof Deno !== 'undefined') {
  // Guarded on Workers and Bun
} else if (process.versions?.bun) {
  // Guarded on Workers and Deno
} else {
  // Not guarded on Workers
}
```

These checks name a runtime:

- `typeof Deno`, `typeof Bun`, `'Deno' in globalThis` and `globalThis.Deno`
- `typeof EdgeRuntime` (Vercel Edge) and `typeof Netlify` (Netlify Edge Functions), against `'undefined'` or the marker's own type (`'string'` for `EdgeRuntime`, `'object'` for `Deno`, `Bun` and `Netlify`)
- `process.env.NEXT_RUNTIME === 'edge'` or `'nodejs'`, which Next.js replaces at build time
- `process.versions.deno` and `process.versions.bun`
- `navigator.userAgent === 'Cloudflare-Workers'`, and `navigator.userAgent.startsWith('Bun')` or `.includes('Deno')`

The minified form of a `typeof` check, such as `typeof Deno < "u"`, names a runtime too. See [Checks for an API](#checks-for-an-api).

The `else` branch of such a check runs on every other runtime, and a guard clause such as `if (typeof Deno === 'undefined') return` covers the rest of the block. Deno Deploy counts as Deno, and Netlify Edge Functions count as both Deno and Netlify. A check that leaves the runtime open, such as `typeof Deno !== 'undefined' || typeof Bun !== 'undefined'`, says only that the runtime is one of them, so its code does not run on the other runtimes. A check on Node (`process.versions.node`) names no runtime, since Bun and Deno answer it too, so it protects nothing by itself.

The `else` branch of a chain of checks with `&&` runs when any one of them fails. When the target's data decides every check of the chain and all of them hold there, the `else` branch does not run on the target. This is the Emscripten test for Node.js:

```js
var ENVIRONMENT_IS_NODE =
  typeof process == 'object' &&
  typeof process.versions == 'object' &&
  typeof process.versions.node == 'string';

if (ENVIRONMENT_IS_NODE) {
  // …
} else {
  WebAssembly.instantiateStreaming(fetch(url)); // Guarded on Workers with nodejs_compat
}
```

On Workers with `nodejs_compat`, `process.versions.node` exists, so the `else` branch is guarded. Without the flag, `process` is missing, and the branch is reported. A check that the data cannot decide, such as a call of a helper (`!h()`) or a test of an option, ends this, so the `else` branch is reported. The same holds for a true `||` chain, as above: it runs when any one of the checks holds.

These checks also work through a `const` that holds the global object, as in `const g = globalThis; if (typeof g.Bun !== 'undefined') { … }`. The `const` can hold `globalThis`, `self`, `global`, another such `const`, or a conditional of them, where `window` can be one of the results, as in `typeof window !== 'undefined' ? window : globalThis`. A `let`, a `var`, a parameter, a name from another file, a name from a destructuring and `window` on its own are not read as the global object, so a check through them guards nothing. A `let` or a `var` does not count even when the code never writes it again. A `const` that copies one of them does not count either. See [Limitations](/guide/limitations).

### Modules of one runtime

A `require()` or `import()` of `bun:sqlite` or `cloudflare:sockets` is guarded in the same way as a load of a Node module that is missing: by a [runtime check](#runtime-checks) or a [`try` block](#try-blocks). A `.catch()`, or a `.then()` with two arguments, guards an `import()` of these modules too. A static `import` cannot be guarded.

On Workers, wrangler must also be able to build the code. Its bundler, esbuild, stops the build when it cannot resolve a module, even in code that never runs. A runtime check does not help, so `if (typeof Bun !== 'undefined') await import('bun:sqlite')` is an error on workerd, and the detail ends with `so the build fails`. The build passes when the load is in the `try` block itself (not in a function inside it, and an `import()` there needs `await`), or when the `import()` has a rejection handler. This also applies to the code of a package. It does not apply to `cloudflare:*`, which wrangler leaves in the bundle.

The rule does not apply when the wrangler config sets `no_bundle: true`, or to build output, because wrangler can then deploy the files as they are. There, a runtime check guards the load as on the other targets.

edgefit applies the build rule to workerd only. On the other targets, a runtime check guards the load.

### Signal handlers

edgefit guards the code of a signal handler on Workers and Vercel Edge, for two reasons. On Workers, a real SIGTERM did not call a handler in the workerd version that edgefit pins. On Vercel Edge, the data allows only `process.env`, see [process](/targets/vercel-edge#process), and a call of `process.on`, `process.once` or `process.addListener` fails there, so no handler is set. So the code of a signal handler does not run there, unless the code emits the event itself, see [Limitations](/guide/limitations). Everything in it is guarded, an API that exists and throws included:

```js
process.on('SIGTERM', () => {
  process.kill(process.pid, 'SIGTERM'); // Guarded on Workers and Vercel Edge
});
```

A handler is the function in a call of `process.on`, `process.once` or `process.addListener`, when the event is a string that starts with `SIG` and no code can change it. The event can be:

- a string in quotes
- a `const` that holds a string, or a template literal or a `+` that joins such strings
- the loop variable of an array that the code writes in place, as in `for (const signal of ['SIGINT', 'SIGTERM'])` or `['SIGINT', 'SIGTERM'].forEach(signal => …)`
- the loop variable of a `const` list that the code only walks, as in `const signals = ['SIGINT', 'SIGTERM']; signals.forEach(signal => …)`, see below
- the loop variable of the list that a method gets, see below

The callback of `forEach` and the other iterators gets the array as its third argument. So a callback with a third parameter, a rest parameter or the name `arguments` can change the array, and its event does not count.

A `const` list counts when the code only walks it by its name, with `for…of` or with one of the iterators below and a callback that cannot change it. Any other use of the name keeps the findings, because other code can then change the list: a method such as `signals.push('exit')`, a member such as `signals.length`, an argument of a call, another name that holds the list, or an export. A `let` or a `var` list does not count either.

The function can be written in the call, or it can be a local function that the call names. A local function gets the same guards when its only uses are these two: a handler in such a call, and a call of `process.off` or `process.removeListener` that removes it. The event of a `process.off` call is not checked.

A list can come from the parameter of a method:

```js
class Server {
  start() {
    this.register(['SIGINT', 'SIGTERM']);
  }

  register(signals) {
    const stop = () => process.kill(process.pid); // Guarded on Workers and Vercel Edge
    signals.forEach(signal => process.on(signal, stop));
  }
}
```

The loop variable holds the strings of the list that the one call passes. This holds when all of these are true:

- The class defines the method once, as a method of its instances with a plain name. A static method, a private method and a field that holds an arrow function do not count.
- The file has one call `this.register(…)`, and `this` in it is the instance. The call can be in a method, or in an arrow function in a method. A call in a function, a field initializer, a static block or another class does not count.
- The argument is an array of strings that the call writes in place. A name that holds the array does not count, because other code can change it.
- The method only walks the parameter, with `forEach`, `map`, `filter`, `some`, `every`, `find`, `findIndex`, `flatMap` or `for…of`. The callback is an arrow function or a function expression that cannot change the array, see above. Any other use of the parameter, such as `signals.length` or `signals.push(…)`, does not count. A method that uses the name `arguments` does not count either.
- The file does not use the method in any other way. A call on another object, a read that is not a call, a key of an object with the name, and a `this[…]` with a computed key anywhere in the file are other uses.
- No other file that edgefit reads mentions the word `register`.

edgefit does not see a call from a file that it does not read, such as your own code when you run `edgefit package`. It does not see a call that reaches the method through a computed key, such as `object[name](…)`, either. See [Limitations](/guide/limitations).

The list also gives the keys of a computed read in the method, as in `for (const name of names) fs[name]()`. So a `node:fs[<expression>]` warning can become the error for the exact API.

The call of `process.on` is not part of the handler. An import at the top of the file is not part of it either. They stay findings where they are findings today. edgefit does not guard the code of a handler on Bun, Deno, Deno Deploy and Netlify Edge Functions, so a finding in it stays there. Deno calls a handler when a signal arrives, and Netlify Edge Functions run Deno.

The code stays a finding when:

- the event can be a string that does not start with `SIG`, such as `exit`, or is not known. An event is not known when it is a `let`, a parameter of a function, a member of an object, a `?:` expression, or a template literal with an unknown part
- the event comes from a list that has a name, and the code uses the name in another way than a walk, as in `const signals = ['SIGINT']; signals.push('exit')`, or the list is a `let` or a `var`
- the list comes from a method that does not meet the conditions above
- the handler is not a function written in the call or the name of a local function. A call such as `make()` runs at once. A `?:` expression, a member such as `this.stop` and a name from another file are not read
- a local function that is a handler is also called, exported or passed to other code, see [Functions that only checked code uses](#functions-that-only-checked-code-uses)
- a function only a handler calls, see [Limitations](/guide/limitations)

### Functions sent to a browser page

Browser automation tools, such as Puppeteer, send a function to a page and run it there. The code of that function never runs on the runtime that makes the call, so everything in it is guarded, an API that exists and throws included:

```js
await page.evaluate(name => {
  return globalThis[name].args; // Guarded on Workers, Bun and Deno
}, bindingName);
```

A page function is a function expression or an arrow function that is the first argument of a call of a method with the name `evaluate`, `evaluateHandle` or `evaluateOnNewDocument`. The call itself and its other arguments are code of the caller, so they stay findings where they are findings today. A function that only a page function calls, such as `read` in `page.evaluate(() => read(key))`, is guarded too, see [Functions that only checked code uses](#functions-that-only-checked-code-uses).

The code stays a finding when:

- the function is not written in the call, as in `page.evaluate(read)`. The code of `read` is checked where it is declared
- the first argument is another expression, such as a `?:` expression or a call like `wrap(() => …)`, or the function is not the first argument
- the call is an optional call, as in `page.evaluate?.(() => …)`. A call through an optional chain, as in `page?.evaluate(() => …)`, is read
- the call is not a method call with one of these names, such as `evaluate(() => …)`, `page.evaluate.call(page, () => …)` or `page.$eval(selector, () => …)`
- a function only another function calls, see [Limitations](/guide/limitations)

A file that the function loads with `import()` or `require()` is still checked, because the load adds the file to the check. An import at the top of the file is checked too.

edgefit does not read what the method does. A method of your own with one of these names that calls the function on the runtime still gets the findings in the function guarded. See [Limitations](/guide/limitations).

### Checks for a global

A check for a global decides which branch runs when the target data says if the target has the global. The code that does not run is guarded, and it is not a finding:

```js
if (!globalThis.FileList) throw new Error('not supported'); // Throws on Workers, which lack `FileList`
const reader = new FileReader(); // Guarded on Workers
```

```js
if (!global.crypto) {
  require('crypto'); // Guarded on every target that has `crypto`
}
```

The forms are `typeof X`, a test of `X`, `'X' in globalThis` and `globalThis.X`, in an `if`, `?:`, `&&`, `||`, `??`, an `else` branch and a guard clause. The minified form of a `typeof` check counts too, see [Checks for an API](#checks-for-an-api). A global that the data does not name decides nothing. On a target where the code can run, it stays a finding. For a global that the data lists as read at load, such as `document` or `DOMParser`, only `typeof X` is a check of the bare name, see [Browser globals by their bare name](#browser-globals-by-their-bare-name). The global object can also be a `const` that holds it, as in `const g = globalThis; if (!g.FileList) { … }`. A `let`, a `var`, a parameter and a name from a destructuring do not count, also when the code never writes them again, because code that edgefit cannot see may write them. A `const` that copies one of them, or that holds a member of one, as in `const w = g.Worker`, does not count either. See [Runtime checks](#runtime-checks) for the names that count.

`undefined` and `NaN` exist on every target, but a value test can see them as missing. `undefined` looks missing to each value test, also to `=== undefined` and `typeof … === 'undefined'`. `NaN` looks missing only to a truthiness test, such as `!globalThis.NaN` or `globalThis.NaN || x`. So the code that such a test runs is not guarded, see [Polyfills](#polyfills). `typeof globalThis.NaN`, `globalThis.NaN === undefined` and `globalThis.NaN ?? x` still decide the branch.

A check such as `typeof window !== 'undefined'` guards the code behind it on a target where the global is missing. The data says that `window`, `document` and the other DOM globals are missing on every target, except the names that a target has, see [DOM globals](/targets/#dom-globals). `Bun` is missing on every target except Bun, and `Deno` is missing on every target except Deno, Deno Deploy and Netlify Edge Functions. A read of them by their bare name in your own code is reported also in a function, see [Deno and Bun in your own code](#deno-and-bun-in-your-own-code). Netlify Edge Functions have a `window` global, so there a check of `typeof window` decides nothing.

A global that the target lacks is `undefined` on the global object. So these uses of `globalThis.X`, `self.X` or `global.X` do not fail, and they are guarded on a target that lacks `X`:

- the checks in [Checks for an API](#checks-for-an-api), such as a test in an `if`, `?:`, `!`, `&&`, `||` or `??`, and an optional member (`globalThis.X?.y`), except in the uses that [Checks for an API](#checks-for-an-api) lists. The right side of `in`, as in `'k' in globalThis.X`, is a use.
- the test of a `while`, `do` or `for` loop
- `Boolean(globalThis.X)`
- a comparison with `===`, `!==`, `==` or `!=`
- the value of a `const` with a plain name that the file does not export in any form, as in `const doc = globalThis.document`. The same list applies to each use of `doc`. Destructuring, as in `const { version } = globalThis.Deno`, throws on a missing global.

A `?.` right behind the global guards the rest of the chain, as in `globalThis.Deno?.env.toObject()`. The global object can be `globalThis`, `self`, `global` or a `const` that holds one of them, see [Runtime checks](#runtime-checks). The chain stops when `Deno` is missing, so the call does not run. The use is guarded when the value of the chain goes into one of these places:

- the test of an `if`, `?:` or a `while`, `do` or `for` loop, the left side of `&&`, the operand of `typeof` or `!`, or a comparison with `undefined` or `null`
- an operand of `||` or `??`. Where the value is used, the right operand counts when the left one is an API, see [Checks for an API](#checks-for-an-api). In a test, such as `if (n || globalThis.Deno?.core.read())`, either operand of `||` counts, because only its truth is read
- a place where nothing reads the value. These places are a statement of its own, an item of a list joined with commas that is not the last item, the operand of `void`, and the init and the update of a `for` loop. They are also the last item of such a list, the right side of `&&`, `||` or `??`, and a branch of `?:`, when the expression around it is one of these places. A call with `await` before it counts too, as in `await globalThis.Deno?.core.read();`. The list is closed. A use in a declaration in the init of a `for` loop, as in `for (let i = globalThis.Deno?.core.read(); ; )`, is not one of these places, because the declaration assigns the value

The right side of an `&&`, and either side of an `||`, goes to the same place as the whole. So `if (n && globalThis.Deno?.core.read())` and `while (n || globalThis.Deno?.core.read())` are guarded. `const v = n && globalThis.Deno?.core.read()` is not guarded. A minifier writes `if (n || X) h()` as the statement `(n || X) && h()`, where the `||` is the left side of `&&`, so it is guarded too.

In any other place the value goes on. On a target that lacks `Deno` it is `undefined`, and the call still does not run. So the finding is a warning, not an error. It says what happens:

```
warning  unsupported  document.querySelector  (workerd)
       does not run: `document` is missing on workerd, so this expression gives `undefined`
```

Examples are a value that is returned, passed to a call, assigned to a `let`, a member or an exported `const`, put in an array or an object, thrown, or used with an operator that does not throw, also with `await` before it. A warning does not fail a check, also when [`levels`](/reference/config) makes `unsupported` an error. edgefit does not follow the value further. A caller that reads a member of a returned value can still fail, and the report only has the warning.

The finding stays an error when the code uses the value in a way that throws on `undefined`:

- a member, a call, `new` or a tag after the end of the chain, as in `(globalThis.Deno?.env.toObject()).PORT` or `(await globalThis.Deno?.core.read()).length`
- destructuring, a spread into a list or a call, `for…of`, `yield*`, the right side of `in` or `instanceof`, and a class that extends the value. A spread into an object, as in `{ ...value }`, does not throw
- a `const` holds the value, a use of the name is one of the two above, and the scope of the `const` has no check of the name, such as `if (v)`, `!v`, `v && …`, `v ? … : …`, `v == null`, `v ?? …` or `v?.x`. So `const env = globalThis.Deno?.env.toObject(); env.PORT` is an error. Each operand of `&&`, `||` and `??` counts as a check, because code can test the result later, as in `const ok = n && v; if (ok) v.x`. edgefit does not read the order of the uses and the checks

The finding is an error in these cases too, whatever happens to the value:

- the `?.` comes after a plain `.` read of the global, as in `globalThis.Deno.env?.toObject()`
- the chain starts at a module, as in `fs?.watch('.')`, because a missing module does not always leave `undefined` in the name
- the chain starts at a name that is not read as the global object, such as a `let`, a `var`, a parameter or a `const` that copies one of them, as in `let g = globalThis; g.Deno?.env.toObject()`
- the target has `Deno` and lacks `env.toObject`

A chain that starts at a bare name, as in `Deno?.env.toObject()`, is not part of this rule, because the `?.` does not stop a ReferenceError when `Deno` is not declared. edgefit reports a bare read in a package only when it runs as the module loads, see [Browser globals by their bare name](#browser-globals-by-their-bare-name). For `Deno` and `Bun` in your own code, see [Deno and Bun in your own code](#deno-and-bun-in-your-own-code).

The guard follows the data of the target. Code that fills the global, in this file or in another one, is not followed, see [Only some guards are understood](/guide/limitations#only-some-guards-are-understood).

Every other use is a finding when no check protects it. Examples are a call, `new`, a member (`globalThis.document.title`, or `doc.title`), `instanceof`, `extends`, a spread, `for…of`, `.call`, `.apply`, `.bind`, a `return`, an export, and an argument of a call other than `Boolean`.

### Browser globals by their bare name

A name that no scope declares throws a `ReferenceError` where the global is missing, whatever the code does with it. Only `typeof document` is safe. edgefit follows this rule for two groups of globals. The first group is the globals that the overrides name as missing: `window`, `document`, `HTMLAnchorElement`, `Deno` and `Bun` on Workers and on Vercel Edge, `document`, `HTMLAnchorElement` and `Bun` on Netlify Edge Functions, `Bun` on Deno and Deno Deploy, and `Deno` on Bun. The second group is each DOM global that the target lacks, such as `DOMParser`, `Node` and `XMLSerializer`, see [DOM globals](/targets/#dom-globals). For these globals, `!document`, `if (document)`, `document && x`, `document ?? x`, `document == null` and `document?.x` are not checks. Each one reads the name, and the read is a use of it.

Each of these two modules fails on Workers:

```js
if (!document) throw new Error('needs a browser'); // `document` is missing
```

```js
const doc = document.implementation.createDocument(null, null, null);
```

Code after `if (!document) throw …` is guarded, because the throw stops it.

edgefit reports a read of one of these globals by its bare name only when the read runs as the module loads. The one exception is [`Deno` and `Bun` in your own code](#deno-and-bun-in-your-own-code). No function, instance field, `if` or `?:` branch, right side of `&&`, `||`, `??` or a logical assignment, loop body, `try` statement (with its `catch` and `finally`) or `switch` case sits around it. Such a read stops the module when it loads. A read in other code may run later or never, for example in a function that only a browser calls, or behind an environment check that edgefit cannot read. edgefit cannot tell, so it does not report the read. This can hide a real failure. A read after the file sets the global itself outside a function, as in `globalThis.document = {}`, is not reported either. See [Limitations](/guide/limitations).

For a global that the overrides name, a read through the global object, such as `globalThis.document.title`, is a finding in any code, also in a function or a branch, when no check protects it. For another DOM global, such as `DOMParser`, edgefit does not report a read through the global object, because a read of a missing global gives `undefined` and does not throw a `ReferenceError`. A member of it, as in `new globalThis.DOMParser()`, throws a `TypeError`, and edgefit does not report that either. A check through the global object protects a later bare read: after `if (!globalThis.document) throw …`, the read `document.title` is guarded.

### Deno and Bun in your own code

In your own code, a read of `Deno` or `Bun` by its bare name is reported wherever it is, also in a function or a branch. Most of the code of a server is in a handler, so a check of a Deno or Bun project against another runtime would pass although each request throws:

```js
export default {
  async fetch() {
    const token = Deno.env.get('TOKEN'); // unsupported on Workers
    Bun.file('x'); // unsupported on Workers
  },
};
```

The checks in [Runtime checks](#runtime-checks) and [Checks for a global](#checks-for-a-global) guard such a read, such as `typeof Deno !== 'undefined'`, a guard clause or `'Deno' in globalThis`, and so does a `try` block whose `catch` does not throw again. A check in a helper of another file, such as `if (isDeno())`, is not followed, so the read is reported.

Your own code is a file that no package owns and that is not [build output](/guide/built-output). A file of a package, also the package that `edgefit package` checks, follows the rule above: a package often picks the runtime in a way that edgefit cannot follow, and you cannot change it. `window`, `document` and the DOM globals follow the rule above in your own code too, because a component often holds code that only a click runs.

Two things in a file turn the rule off for that global in that file, because edgefit then cannot tell that a read fails:

- The file sets the global, as in `globalThis.Deno = shim`, also in a function.
- The file keeps the answer of a check: it stores, returns or passes it, or takes it as a `switch` case. An example is `const runtime = typeof Deno === 'undefined' ? 'node' : 'deno'`, where `if (runtime === 'deno')` guards the read. This can hide a read that no check protects.

### Code a package ships and the target does not run

A bundle can hold code that a target never runs, and that no check in the code shows. Next.js's Edge bundle holds the code for Cache Components, which Next turns off on the Edge runtime, and a timing call that only `next dev` makes. edgefit keeps a reviewed list of such cases in `data/unreached.json`: the package, the releases it was read in, the file, the other files that hold the condition when it is not in that file, the APIs, the options that make the code run when the entry names any, the target, why the code does not run and where that is stated. A finding in a listed file is guarded and shows the reason, unless the project sets an option that the entry names (see [Options of the package](#options-of-the-package)) or the entry says that the code [runs only in some cases](#code-that-runs-only-in-some-cases):

```
guarded  unsupported  setImmediate  (vercel-edge)
       next@16.3.8  node_modules/next/dist/esm/server/app-render/cache-signal.js:163:23
       not reached: Only used with Cache Components, and Next.js turns the Edge runtime off for projects that enable it, except for Middleware, so a route on Vercel Edge never reaches it.
```

An entry applies to a check of the source and of build output alike. An entry that names options is read in a different way in the two: see [Options of the package](#options-of-the-package). A release outside the listed range is checked as usual, so a new release is not assumed to behave the same. A weekly check reads the latest release and flags an entry whose files or APIs no longer match. The new release is checked as usual until a maintainer merges a pull request that widens the range. The check opens that pull request when every file that the newest range of the package names, and every file that its entries list as holding the condition, has the same bytes in the new release and in the last release of that range.

### A module that a package file stores

Some code keeps a Node.js module in a lookup table and reads it later, as `follow-redirects` does for `node:http` and `node:https`. A check cannot follow a module that is stored this way, so it reports the module as `unknown`. edgefit keeps a reviewed list of such files in `data/stored-modules.json`: the package, the releases it was read in, the file, the modules, the members that the file reads of them, why those are the only ones, and where that is stated. A listed file counts as a use of those members of the module, and the module is no longer `unknown`. This also covers a module that one file stores in a property of another module's export object and a third file reads, which no rule follows. A release below the listed range, another file, or a member that the list does not hold is checked as usual. A weekly check reads the latest release and flags an entry whose file or members no longer match. The new release is checked as usual until a maintainer merges a pull request that widens the range. The check opens that pull request when every file that the newest range of the package names has the same bytes in the new release and in the last release of that range.

### Code that runs only in some cases

Some code of a package does run on the target, but only in a case that no option name shows. `bullmq` starts a child process only when a processor is a file path. `google-auth-library` asks `gcloud` only when no project id is configured, and starts an executable only for executable-sourced credentials. An entry of the [list of code that a target does not run](#code-a-package-ships-and-the-target-does-not-run) says such a case with `when`. A finding that matches it is not guarded. It is a warning that says when the code runs, and every format counts it as a warning:

```
warning  unsupported  node:child_process.fork  (workerd)
       every child_process function throws ERR_METHOD_NOT_IMPLEMENTED; Workers cannot spawn processes (runs only when a processor is a file path)
       bullmq@6.9.2  node_modules/bullmq/dist/esm/classes/child.js:1:10
```

`edgefit check` exits `0` for it. edgefit does not look whether your project is in that case, so read the warning: when it is, the call fails. `levels` can turn the category `off`, but cannot make such a finding an error. In `edgefit package` and the package table, the package is a warning, not a pass. A use of the same API with no condition is still an error. In build output, the entry applies only where the package is known.

### Options of the package

Some code in a package runs only when the project sets an option of its API, as `fastify` does for `http2: true`. A usage that sits behind a test of an option that its function gets, such as `if (options.http2)`, `options.http2 === true`, `options.http2 ? a : b` or `if (!options.http2) return` before the code, is guarded when no file of the graph sets that option to a value other than `false`, `0`, `null`, `undefined` or `''`. A property of an object literal, a member assignment, and a value that is not a literal count as a setting. A destructuring pattern in your code, such as `const { http2 } = env` or `function f({ http2 }) {}`, reads the name and sets nothing, so it does not count, also when it gives the name a default value, as in `{ http2 = true }`. An object literal on the right side, as in `const { a } = { http2: true }`, still counts, and so does a pattern that assigns to a member, as in `({ a: target.http2 } = env)`. The verbose list says `runs only when the option `http2` is set`. When the project sets the option, the usage is an ordinary finding, so run `edgefit check` on your app. An option that a package function reads through a destructured parameter, or through `this`, is not recognized.

An entry of the [list of code that a target does not run](#code-a-package-ships-and-the-target-does-not-run) can name the options that make the code run. It applies only when no file of your own code in the graph sets one of them. A setting is as described above, and a name matches by name only, so a property with the same name for another call also counts. So `got(url, { http2: true })` gives an ordinary finding, and `got(url)` gives a guarded one. The same holds for `sendmail` of `nodemailer`, `autoEncryption` of `mongodb` and `sslnegotiation` of `postgres`. An option that is set only in a connection URL is not seen.

An entry can also name an option as a path, such as `auth.lock` for `@supabase/auth-js`. `createClient` of `@supabase/supabase-js` takes this option as `{ auth: { lock: navigatorLock } }`. A file sets a path when a property `lock` is in an object literal that is the value of a property `auth`. Other objects can enclose the object of `auth`, so `{ supabase: { auth: { lock } } }` also sets it. The value follows the same rule as for a name. These do not set the path, so the finding stays guarded:

- A property `lock` that is not directly in the object that is the value of `auth`, such as `{ lock }` or `{ auth: { other: { lock } } }`.
- A value of `auth` that is not an object literal, such as `const auth = { lock }`, an array, a call, or `options.auth = { lock }`.
- A member assignment, such as `settings.auth.lock = fn`.
- A destructuring pattern.

Three more cases do not bring the finding back. A file of a package does not count, because a package forwards the option that its own user sets. A nested property, such as `{ hooks: { http2: true } }`, does not set the plain name `http2`, and the finding stays guarded. Only an entry that names the path can read it. In build output edgefit does not read the options, so the entry applies also when the project sets one. The code of the project and of its packages is in the same files there.

### Production builds

Every bundler replaces `process.env.NODE_ENV` with a constant for a production build and drops the code that the constant rules out. edgefit does the same on `workerd`, `netlify-edge` and `vercel-edge`, with `production` as the constant. Bun and Deno set no value, so on those targets both branches are checked. A comparison of `process.env.NODE_ENV` with a string decides which branch runs, in an `if`, `?:`, `&&`, `||`, an `else` branch, a guard clause, and a helper, a `const`, or a `let` or `var` that is not set again and holds the check. The branch that does not run is not checked, and an `import` or `require` in it is not followed. This is how React's development build, with its `MessageChannel`, stays out of a report.

To check the development build, set `env: { NODE_ENV: 'development' }` in the [config](/guide/configuration#environment).

### Helpers

A check kept in a helper is understood when the helper is in the same file, has no parameters, is not `async`, and only returns the check or tests it in one `if` (see below). So is a `const` that holds one, also one from another file (see below), and a `let` or `var` that its block does not set again:

```js
const isDeno = typeof Deno !== 'undefined';
var reading = typeof FileReader !== 'undefined';
const hasWatch = () => typeof fs.watch === 'function';

if (hasWatch() && !isDeno) fs.watch(dir, onChange);
if (reading) reader = new FileReader();
```

A helper can also return a string behind each check, as a list of `if (check) return 'name';` and a last `return 'other';`. Then a comparison of its result with one of the strings holds the check behind that string, also through a `const` that holds the call:

```js
function detectPlatform() {
  if (typeof Deno !== 'undefined') return 'deno';
  if (typeof EdgeRuntime !== 'undefined') return 'edge';
  return 'unknown';
}

const platform = detectPlatform();
if (platform === 'deno') console.log(Deno.build.os);
```

A string counts only when one `if` alone returns it, so a string that two returns give, or that the last `return` gives, holds no check. Only the branch where the result equals the string is guarded, since the other branch tells nothing about which check failed.

A `static` method of a class in the same file counts like a helper, as in `Monitor.isAvailable()`, when it has no parameters and the file does not set it again with `Monitor.isAvailable = …`.

A helper can also test the check in one `if` and return `true` or `false`. The `if` and one `return` after it are its only statements, or the `if` has an `else` (not an `else if`) and is its only statement. The two returns must have different values. So `if (check) { return true; } return false;` holds the check, and `if (check) { return false; } return true;` holds the opposite check. A minified helper that returns `!0` and `!1` in place of `true` and `false` counts too.

edgefit does not follow a `let` that its block sets again, or a `var` or a helper function declaration that its function sets again, because the check may no longer hold. A helper `function isDeno() { … }` that the file later sets with `isDeno = () => true` is no longer a check. A `var` belongs to the whole function, so a write outside the block of the `var` counts too. At the top level of a file, a write anywhere in the file counts. A write is an `=`, a `++`, a loop over the name, a second `var` with a value, or a function declaration with the same name. A write in a nested function or block that declares its own variable with the same name does not count. See [Limitations](/guide/limitations).

A `const` that holds a check can also come from another file of the project or of a package. The import gives the same guards as the `const` in the other file when these are true:

- The other file declares the `const` with `export const`, or exports it with `export { name }` or `export { name as other }`, at the top level of the file.
- The importing file imports it by name, as in `import { isDeno } from './runtime.js'` or `import { isDeno as deno } from './runtime.js'`.

A file between them can pass the name on with `export { name } from` or with an import that it exports again. A `let` or `var`, a default import (`import runtime from` or `import { default as runtime } from`), a namespace import (`import * as runtime`), `export * from`, `require` and a helper do not count. A `const` whose check uses a check that its own file imports, as in `export const isNode = !isDeno && …`, gives only the guards of the part that does not use the import. A part of the check that uses a name that is local to the other file, such as a computed key or `require.main`, gives no guard. In build output, edgefit does not follow such a `const` to another file. This is a run with `--built`, or with an entry below a `nitro.json`.

A `process.domain` that is truthy, or that a comparison with `null` rules out, guards the `domain` module, because only that module sets the value. Node.js sets it to `null` first, so `typeof process.domain`, `'domain' in process` and `process.domain !== undefined` do not guard the module.

Helpers can call other helpers. edgefit does not follow a helper that is imported from another file or has parameters. It also does not follow a helper with any statement other than those above. See [Limitations](/guide/limitations).

### Functions that only checked code uses

A check also covers a function in the same file when only checked code uses the function. A use is a call of the function, its name as a value, or its name in JSX, such as `<Download />`. A use in JSX counts as a use with no check. When each use is behind a check, the code in the function gets the checks that all of the uses share:

```js
const IS_CLIENT = typeof window !== 'undefined';
const saveAs = IS_CLIENT ? downloadSaveAs : () => {};

function downloadSaveAs(blob) {
  const url = URL.createObjectURL(blob); // Guarded on Workers, which lack `window`
}
```

A use as a [signal handler](#signal-handlers) or in a [page function](#functions-sent-to-a-browser-page) also counts as a use behind a check. So does a use in a [polyfill store](#polyfills), such as `globalThis.fetch ??= myFetch`. The check of a polyfill store depends on the target. On a target that lacks the global, or whose data does not mark it as supported, the store runs, so the code in the function is not behind a check. A use in code that never runs, such as a branch that `NODE_ENV` rules out, does not count. A use inside the function itself does not count. The function gets no checks when:

- one use has no check
- the file exports the function in any form: `export`, `export default`, `exports.x` or `module.exports`, also inside a check
- the file sets the name again, or declares the same name again
- the file calls `eval`
- the uses share no check, such as stores to two different globals: `globalThis.fetch ??= watch` and `globalThis.Bun ??= watch`

A function that only another function calls gets no check, even when checked code calls that other function. See [Limitations](/guide/limitations).

A class in the same file follows the same rules, with a use of its name in place of a call. When each use, such as `new Monitor()`, is behind a check, the code that runs for an instance gets the checks: the constructor, the methods and accessors that are not static, and the values of the fields that are not static:

```js
class BrowserMonitor {
  constructor() {
    window.addEventListener('online', this.update); // Guarded on Workers, which lack `window`
  }
}

export const monitor = () =>
  typeof window !== 'undefined' ? new BrowserMonitor() : new NoopMonitor();
```

A static member, a static block, a computed key and the parent class run when the class is defined, so they get no checks. A use of the class in them, such as `static instance = new Monitor()`, counts as a use with the checks around the class.

## Clean runs

When nothing is found, edgefit prints:

```
No known incompatible reachable APIs found.
```

The wording is deliberate. It means none of the APIs edgefit could see are known to be a problem. It is not a guarantee that the project works.

## Code behind a main module check

An imported CommonJS file is not the project entry. In that file, edgefit treats `require.main === module` as false. It also reads the comparison in the reverse order, `module === require.main`. Code behind the check is not checked. This includes named functions used only by that code, with the helpers and bindings they use. A function that is exported or used elsewhere stays checked. Repeated local names stay checked.

A module that only a `require()` behind the check loads is not in the graph, as when a `NODE_ENV` check removes the branch. It stays when another live `require()` loads it. The actual graph entry keeps both branches. A local variable or parameter named `require` or `module` does not count as the CommonJS check. One parameter counts: the second parameter of a CommonJS factory, such as the `__commonJS` helper of esbuild. A factory is a function with two parameters that is given to a local helper. The helper makes a `{ exports: {} }` object. The factory sets `exports` on its second parameter and does not write to that parameter.
