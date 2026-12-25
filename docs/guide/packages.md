---
description: "Check an npm package's compatibility with edgefit package on Cloudflare Workers, Bun or Deno, learn what a pass means, and add a badge."
---

# Check an npm package's compatibility

`edgefit package` checks a published package, not a project. It is the tool behind the [npm package compatibility table](/packages/) and the badge you can put in a README.

```sh
npx edgefit package hono
npx edgefit package @scope/name@^2 --target workerd
npx edgefit package .            # your own package, after you build it
```

## How it works

1. For a directory, edgefit first packs a copy of it with `npm pack`. The copy has no `prepare` script, because npm 10 runs that script even with `--ignore-scripts`. Build the package before you check it, because no script of the package runs. Then the package is installed into a temporary project with `npm install --ignore-scripts`. Its code is never run, only read, and the project is deleted afterwards.
2. Each public entry point, one for every checked subpath in `exports` (or `main` without one), gets an entry file that imports it as a namespace. Every export counts as used, which is the worst case for "I import this entry point". A finding that only some exports reach is listed under those exports and does not change the status of the entry. edgefit does not check a subpath that maps only to files that are not script files. A script file ends in `.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.mts`, `.cts` or `.tsx`, or has no extension. A file with another extension is not a script file. Examples are a sourcemap, a JSON file, a CSS file and a type declaration file (`.d.ts`). The text report prints a `skipped` line for such a subpath, with the reason. The subpath has no row in the grid of the report. The JSON result lists it in `skipped`. A subpath that `--skip` removes, or that `--export` does not name, is not listed.
3. The usual [check](/guide/findings) runs on each entry for each target.

A subpath passes when there are no findings, warns when there are only warnings, and fails when there is an error. The result of a target is the result of its main entry. Warnings are never shown as passes.

The result of a target is the result of the main entry (`.`), because that is what an import of the package gets. When a subpath is worse, `edgefit package` names it on a `worst subpath` line, and the [npm package compatibility table](/packages/) shows it as a second, smaller mark, and names it in the tooltip of the cell. The row detail lists the subpaths that are not a pass, with their finding counts. A finding that only some exports of an entry reach, such as `createServer` of `mysql2`, which needs a port that a Worker cannot open, is listed under those exports in the detail, and `edgefit package` names the worst export on a `worst export` line when it is worse than the result of the target. The table shows the worst export as another small mark when it is worse than the result of the target, and names it in the tooltip. The module body and what every export reaches still set the status. `edgefit check` gives the same finding to a project that imports the export, and none to a project that does not. The entry file is in [node mode](/guide/limitations#reachability-follows-imported-names), so the `default` export of a CommonJS module is all of `module.exports`, also when the module sets `__esModule`. A project that imports `default` from a file that is not in node mode gets only the `default` export of a module that sets `__esModule`. The status filter and the sort of the table use the result of the main entry. A package without a main entry, or whose main entry could not be checked, takes the worst subpath.

A package that has no `.` entry, such as `firebase`, can name the subpath that stands for it: `edgefit package firebase --main ./app`. The result of a target then comes from that subpath, `edgefit package` prints `main entry: ./app`, and the worst subpath is still named when it is worse. A row of the table does the same with a `main` field in `table/packages.json`. The subpath has to be one that is checked, so it cannot be one that `--skip` or `--export` leaves out. A subpath that edgefit skips is not checked, so it cannot be the main entry either.

## Reading the result

Under the grid, the text report says why a target does not pass:

```
$ edgefit package sharp --target workerd
subpath  workerd
.        ✗
overall  ✗

  . on workerd: 3 errors, 1 warning
    unsupported  native addon sharp  is a native addon, which this target cannot load
    unsupported  node:child_process.exec  every child_process function throws ERR_METHOD_NOT_IMPLEMENTED; Workers cannot spawn processes
      fix: Workers cannot start processes. Do that work outside the Worker, at build time or in a service the Worker calls with fetch.
    unsupported  node:child_process.spawnSync  every child_process function throws ERR_METHOD_NOT_IMPLEMENTED; Workers cannot spawn processes
      fix: Workers cannot start processes. Do that work outside the Worker, at build time or in a service the Worker calls with fetch.
    mismatch  node:process.report.getReport  returns an empty object, so a report has no header or other field
```

Each line has the category, the API and what is wrong. A `fix:` line follows when edgefit has a suggestion. Errors come first.

The subpaths that fail or warn on a target share one list, and their names are on the line above it. A finding that several subpaths have is printed once. When not all of them have it, an `only in` line names the ones that do. The counts on the first line count such a finding once. When the subpaths have it in different files, the counts include each place, and an `in 2 places` line says so. `--verbose` lists each place.

The report shows 5 findings for each target, then a line such as `and 4 more, use --verbose`. With `--verbose` it lists all of them, each with its file and, for a dependency, the `via` chain of imports:

```
    unsupported  node:child_process.exec  every child_process function throws ERR_METHOD_NOT_IMPLEMENTED; Workers cannot spawn processes
      fix: Workers cannot start processes. Do that work outside the Worker, at build time or in a service the Worker calls with fetch.
      node_modules/detect-libc/lib/detect-libc.js:21:20
      via sharp > detect-libc
```

The [JSON result](/reference/json#package) has the same findings, with `location`, `chain` and `suggestion`.

## What a pass means

A static check found no API that the target lacks or stubs, in the code that a public entry point of the package runs when it loads, or that every export of it reaches. A finding that only some exports reach is listed under them. Code that runs only when the project sets an option of the package's API counts when the project sets it, so run `edgefit check` on your app. An entry of the [list of code that a target does not run](/guide/findings#code-a-package-ships-and-the-target-does-not-run) that names an option hides its finding only when the project does not set that option. It was checked against [pinned data](/guide/status), for the resolved version on the check date.

In the table, the main entry mark is the result of the main entry only. The second mark is the worst subpath, when it is worse than the main entry. A third mark is the worst export, when it is worse than the result of the target.

## What a pass does not mean

- The package was not run.
- Dynamic requires and imports, and `jsr:` imports, are reported as `unknown`, which is a warning.
- Native addons show up only as findings.
- Platform limits such as bundle size and CPU time are not checked.
- A different version may differ.
- What your own app imports may be narrower, and therefore better. Run `edgefit check` on your app.

The [limitations](/guide/limitations) apply to packages as they do to projects.

## Badges

`edgefit package <name> --badge badge.svg` writes a static SVG such as `edgefit | workerd ✓ bun ✓ deno ⚠`: green for a pass, amber for warnings only, red for a failure, grey when the check could not run. Commit it, or regenerate it in CI.

A badge shows the result of the main entry, the same as the row of the table. The row detail lists a subpath that is worse. The Markdown snippet in the table uses this badge.

Packages in the table have badges at `https://edgefit.kitdev.space/packages/badges/<name>.svg`, with `@scope/name` written as `scope__name`, and `<name>.<target>.svg` for one target. Each row of the table shows the Markdown to copy. The badge should link to the package's row, so the caveats are one click away:

```md
[![edgefit](https://edgefit.kitdev.space/packages/badges/hono.svg)](https://edgefit.kitdev.space/packages/#hono)
```

For shields.io styling, use `https://img.shields.io/endpoint?url=https://edgefit.kitdev.space/packages/badges/<name>.json`.

The results for the popular libraries are in the [npm package compatibility table](/packages/).

## Verified rows

A static result can be wrong in two ways: the data about a runtime can be wrong, or the trace can miss or add a finding. A run on the real runtime is a second, independent check. After each table run, CI installs each package with its install scripts and runs it on Bun, Deno and workerd. CI sets `PUPPETEER_SKIP_DOWNLOAD` for each install, so the install script of `puppeteer` does not download a browser. No run needs a browser. A cell that the run agrees with gets a ✔ mark. The mark describes one resolved version. Netlify Edge and Vercel Edge have no local runtime, so they are not run.

A cell can have one of these outcomes:

- **verified**: the run agreed with the row. For a pass, the main entry loaded on the runtime. For a failure, the run threw an error that matches an error finding that fails the row on that target, one that every export reaches. A finding under some exports does not change the status of a row, so a run that throws it is confirmed, not verified. The cell shows the ✔ mark, and the row detail says what ran.
- **confirmed**: the runtime failed, but on a different error before the finding. The status agrees, but the finding was not reproduced. An API that returns an empty value can cause this. For example, `process.report.getReport()` returns an empty object on workerd. `better-sqlite3` reads `getReport().header.glibcVersionRuntime`, so the run throws a `TypeError` before it reaches the native addon that fails the row. The row detail shows the error. The cell has no mark.
- **mismatch**: a failing row ran with no error, or a passing row failed to load. The script or edgefit is wrong, or an optional peer that CI installed fails on the runtime. Nothing is published for the cell, and the verify job fails so the problem is seen.
- no outcome: a row with warnings only, a row that could not be checked, a run that timed out, an install that failed, an optional peer that did not install, a failing row that has no reach script or whose script was rejected, a failing row whose run ended with no error when every error finding that fails it is `mocked`, or a run that failed on the network. A mocked API does nothing instead of throwing, so a run cannot show it.

A pass only means that the main entry loads. No run can choose which exports to call for a pass, so a pass claims nothing more. A row with warnings only is not verified, because a run that ends with no error says nothing about an API that edgefit cannot check.

CI also installs the optional peers that the main entry of a row names in a note for that runtime, such as `peer react not installed, checked in your project` for `zustand`. It installs each peer in the same folder as the package, at a version in the range that the package gives for it in `peerDependencies`. A ✔ on such a row means that the main entry loaded with those peers present. If a peer that a note names does not install, the cell has no outcome. The note stays in the row detail, because the static check does not install peers.

An error matches a finding when the error has the code that the finding names, such as `ERR_UNSUPPORTED_OPERATION`, and its message or stack names the member of the API, such as `watch` for `node:fs.watch`. The run reads the whole `cause` chain of the error. A native addon finding matches the error of the addon loader. A finding for a read of a file that the package ships, such as `node:fs.readFileSync(<package file>)`, matches an `ENOENT` error whose message or stack names the member that reads. On workerd, a load error about `__dirname`, `__filename` or a dynamic `require` comes from the bundle that the run makes, so it is never a match.

A row that fails on a runtime needs a reach script for that runtime to be verified, when its finding is in code that loading the package does not run. The script runs after a load that finishes without an error. The script is `table/verify/<file>.mjs`, where `<file>` is the name of the badge file (`sentry__node` for `@sentry/node`). It imports the package by its name or a subpath, and exports one function, `run`, which calls an export that reaches the finding. When the finding is listed under exports, the script must import one of them, or it is rejected before it runs. The script must throw the error of a finding on each runtime where the row fails, and finish on the others. A script that opens a resource closes it. A script that needs the network says so in a comment. A new row that fails on a runtime needs its reach script in the same pull request, unless its load already throws the error of an error finding. A row that passes on a runtime needs no script for it, because its load verifies it. A row needs no script when no script can make the run throw the error of a finding, such as `mssql` on workerd. The `notes` field of the row in `table/packages.json` then says why the cell has no mark. A row that lacks a script that it needs shows no mark.

## Adding a package to the table

Open an issue with the package request form, or a pull request that adds one line to `table/packages.json`, and a reach script for a row that fails on a runtime. CI runs `edgefit package` on the added package, so the pull request shows its result. A package that needs a generate step before it can be imported, such as `@prisma/client`, is not a row. Its users run `edgefit check` on their project.

A new row that fails on a runtime needs a `notes` field that says why, and a reach script, in the same pull request. The script must call an export that reaches the finding. See [Verified rows](#verified-rows) for the rows that need none.

The Package list job of CI runs `edgefit package` on each added row, as the table does, with the `skip` and `main` fields of the row. It fails for a row that has no result. It also fails for a row that fails, or cannot be checked, on a target and has no `notes` field. The `notes` field is in `table/packages.json`, and it says why in one sentence. The site shows it in the detail of the row. The job does not check the reach script. Without one, the cell only gets no ✔ mark.

The job uses the mark of the row, which is the result of its main entry. A subpath that fails does not make the job fail when the main entry passes, as `hono/bun` on workerd does not. The same holds for an export that fails while the main entry passes. The comment lists both. The job shows the results of each added row in the job summary and in one comment on the pull request. A pull request from a fork gets no comment, because its token is read-only.

## Optional peer dependencies

`edgefit package` does not install peer dependencies. An optional peer that is not installed gives no finding. The entry lists it as a note, `peer react not installed, checked in your project`, in the output of `edgefit package`, in the `notes` of the entry in the JSON result, and in the row detail of the table. The status of the entry comes from the other findings. `edgefit check` on a project does not change: a missing optional peer there is still an `unknown` warning, because the code of the project can reach it. The verify job of the table is the exception: it installs the optional peers that the main entry of a row names in a note. See [Verified rows](#verified-rows).

## Modules that the user names

Some packages load a module that their user chooses, such as `require(mod)` for a view engine that the user configures. The name comes from a parameter of the function around the call, a property of one, or a value set from one, and the file does not call that function by its name. The module is not part of the package, so its support is not a finding of the package. The entry lists it as a note, `loads a module the user names (view.js:81)`, in the same places as an optional peer. The status of the entry comes from the other findings. `edgefit check` gives the same note, with the name of the package in front, in the `note:` lines under the target header and in `suppliedLoads` of the JSON output. The two outputs agree. A name built with a prefix, such as `require('./locales/' + name)`, is not a module that the user names, and stays `unknown`. So does a function that its own file calls with a name of its choice. In build output, such as a Next.js or Nuxt build, the rule does not run and the call stays `unknown`, because the output holds the callers of its own functions.
