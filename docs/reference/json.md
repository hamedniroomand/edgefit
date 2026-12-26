---
description: 'edgefit JSON report reference: the versioned output of check, compare, package and diff, with the schema and stability rules.'
---

# JSON reports

Every command that takes `--format json` prints a versioned object. `version` changes only on breaking changes to the shape. `edgefit diff` reads reports of version 1 and 2, so a base report written before version 2 still works as the base.

| Version | Change                                                                                                                                     |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 2       | Each target lists `entries` where version 1 had one `entry`. A version 1 report is read as `entries: [entry]`. `compare` and `diff` follow |

## Schema and stability

The schema of the `check` report, version 2, and of the [error document](#errors), is at [`/schema/report-v2.json`](https://edgefit.kitdev.space/schema/report-v2.json). It is JSON Schema draft-07. A later report version gets its own file, so this URL never changes meaning. The schema lists the required fields and allows unknown fields, so a report with a new field still validates.

The npm package includes the schema of the version you install. Import it as `edgefit/schema/report-v2.json` to validate a report offline.

A test in the edgefit repository checks reports from real fixture projects against a strict copy of the schema that rejects unknown fields. A change to the report fails the build unless the schema changes with it.

A change is breaking when it removes a field, renames a field, changes the type of a field, or changes what a value means. A breaking change raises `version`. Adding a field, adding a value to `category` or `suggestion.kind`, and adding a target is not breaking. Read a report with code that ignores fields it does not know.

## Errors

With `--format json`, `check`, `compare`, `diff` and `package` print one document on stdout when they stop with exit code `2` or `3`. stderr has the message and the hint as plain text, with a stack trace for exit code `3`.

```json
{
  "version": 2,
  "error": {
    "kind": "input",
    "message": "Could not resolve the module graph: …",
    "hint": "Install the project dependencies first, and check the entry and tsconfig paths."
  }
}
```

| Code | `kind`     | Meaning                                                                                                                          |
| ---- | ---------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `0`  | none       | A report without error-level findings                                                                                            |
| `1`  | none       | A report with error-level findings                                                                                               |
| `2`  | `input`    | Invalid arguments or config, or edgefit cannot resolve the project                                                               |
| `3`  | `internal` | An unexpected error in edgefit. Please [report it](https://github.com/hamedniroomand/edgefit/issues/new?template=bug-report.yml) |

`hint` is the next step to take. It is left out when there is none. A run where some targets were checked and others failed exits with `2` and prints its report, with a [`failed`](#check) list.

## check

```sh
edgefit check --format json
```

```json
{
  "version": 2,
  "summary": { "errors": 1, "warnings": 1 },
  "targets": [
    {
      "key": "workerd",
      "platform": "Cloudflare Workers",
      "conditions": ["workerd", "worker", "browser"],
      "data": "workers-nodejs-compat-matrix@ee58120 (workerd 1.20261217.1), ...",
      "settings": "compatibility_date 2026-12-17, flags: nodejs_compat (from wrangler.jsonc)",
      "notes": [],
      "entries": ["src/index.ts"],
      "modules": 5,
      "ignored": 0,
      "guarded": [],
      "suppliedLoads": [],
      "findings": [
        {
          "id": "ef_3fa09c21b7",
          "category": "unsupported",
          "level": "error",
          "api": "node:fs.watch",
          "target": "workerd",
          "message": "node:fs.watch file watching is not implemented; throws ERR_UNSUPPORTED_OPERATION",
          "detail": "file watching is not implemented; throws ERR_UNSUPPORTED_OPERATION",
          "package": { "name": "chokidar", "version": "4.0.1" },
          "location": { "file": "node_modules/chokidar/index.js", "line": 5, "column": 13 },
          "otherLocations": [],
          "chain": ["src/index.ts", "src/dev/reload.ts", "chokidar"],
          "source": "https://github.com/cloudflare/workerd/tree/v1.20261217.1/src/node/internal/internal_fs_callback.ts",
          "suggestion": {
            "kind": "change",
            "text": "chokidar watches files, which Workers cannot do. Import it from development tooling only, and keep it out of what the Worker's entry imports.",
            "target": "workerd",
            "source": "https://github.com/paulmillr/chokidar/blob/4.0.3/README.md"
          }
        }
      ]
    }
  ]
}
```

`skipped` lists the targets left out because they have no entry, each as `{ key, searched }`, where `searched` names the places the target looked. It is empty when every target ran. `failed` lists the targets whose module graph could not be resolved while other targets were checked, each as `{ target, message, hint? }`. It is left out when every target was checked, and the exit code is 2 when it is there.

`unusedIgnoreRules` lists the `ignore` rules of the config that match no finding on any target, each as `{ package?, api?, reason? }`. It is left out when there are none, and when the run [cannot judge the rules](/guide/configuration#rules-that-match-nothing). It never changes the exit code, so a script that wants to fail on an old rule reads it:

```sh
edgefit check --format json | jq -e '.unusedIgnoreRules == null'
```

`entries` lists every entry the target was checked from, relative to the root, sorted. A target that has no entry of its own and uses another target's lists those. The list is empty when the target has nothing to scan, such as a Pages output folder that holds static files only. Then `notes` says why.

`guarded` has the same shape as `findings` and holds usages that do not fail the check because the code guards them: it only runs when the API exists, catches the error of its absence, or only runs on another runtime (see [guarded usages](/guide/findings#guarded-usages)). They are not counted in `summary` and never fail a check.

`suppliedLoads` lists each `require()` or `import()` of a name that the user of the code gives, as `{ "package": "express", "place": "view.js:81" }`. `package` is left out for the code of the project. These are not findings. See [modules that the user names](/guide/packages#modules-that-the-user-names).

### Finding

| Field            | Type                    | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`             | `string`                | A short ID such as `ef_3fa09c21b7`. It is the same in every run for the same target, category, API and owner (the package, the file for your own code, or `build output` for code that has no file of your project). Versions and line numbers do not change it. A finding with `givesUndefined` or `condition` has its own ID, so one API can have an error and such a warning. It is unique in `findings` and unique in `guarded`. When some uses of an API have a guard and some do not, the same `id` is in both lists |
| `category`       | `string`                | `unsupported`, `mocked`, `mismatch`, `web` or `unknown`                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `level`          | `string`                | `error` or `warning`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `api`            | `string`                | The API, such as `node:fs.watch` or `require(<expression>)`                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `target`         | `string`                | The target key                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `message`        | `string`                | A full sentence, including the API                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `detail`         | `string`                | What is wrong, without the API                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `package`        | `object \| undefined`   | `{ name, version }` of the owning package. Absent for your own code                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `location`       | `object`                | `{ file, line, column }`, relative to the root, with `/` separators                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `otherLocations` | `object[]`              | Other places the same package uses the same API, each place once                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `chain`          | `string[]`              | Import chain from the entry                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `source`         | `string \| undefined`   | Link to the source behind the result: the runtime source for a curated entry, the TypeScript declaration for a DOM global                                                                                                                                                                                                                                                                                                                                                                                                  |
| `suggestion`     | `object \| undefined`   | What to do about it: `{ kind, text, target, source }`, plus `package` for a `replace` and `setting` (`{ name, value }`, with `remove: true` when the value is to be taken out) for a `setting`. Never set on `guarded` entries                                                                                                                                                                                                                                                                                             |
| `givesUndefined` | `true \| undefined`     | Set on a warning about a use behind a `?.` after a global that the target lacks: it does not run, and the expression gives `undefined` (see [checks for a global](/guide/findings#checks-for-a-global))                                                                                                                                                                                                                                                                                                                    |
| `buildOutput`    | `true \| undefined`     | Set when the code is in build output and edgefit gives it no file of the project, such as code with no sourcemap mapping, or code that the bundler wrote. It has no `package`, and reports show `build output` as its owner                                                                                                                                                                                                                                                                                                |
| `exports`        | `string[] \| undefined` | The exports of the checked package that reach this finding, when only some of them do. Set only by `edgefit package`, and by `check` with `byExport`                                                                                                                                                                                                                                                                                                                                                                       |
| `unreached`      | `object \| undefined`   | `{ reason, source }`, set on a `guarded` entry that [edgefit's data](/guide/findings#code-a-package-ships-and-the-target-does-not-run) says the target never runs                                                                                                                                                                                                                                                                                                                                                          |
| `condition`      | `object \| undefined`   | `{ when, reason, source }`, set on a `warning` in code that [edgefit's data](/guide/findings#code-that-runs-only-in-some-cases) says runs only in some cases. `detail` and `message` end with `(runs only when <when>)`                                                                                                                                                                                                                                                                                                    |
| `guarded`        | `true \| undefined`     | Set on entries of `guarded`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

## compare

```json
{
  "version": 2,
  "targets": ["workerd", "bun", "deno"],
  "skipped": [],
  "apis": [
    {
      "api": "node:fs.watch",
      "packages": ["chokidar"],
      "results": { "workerd": "unsupported", "bun": "supported", "deno": "supported" }
    }
  ]
}
```

`skipped` is the same list as in the `check` report. Each value in `results` is a category, `conditional` or `supported`. When an API has several findings on a target, the worst one decides: `unsupported`, `mocked`, `mismatch`, `conditional`, `web`, then `unknown`. `conditional` is a warning in code that [runs only in some cases](/guide/findings#code-that-runs-only-in-some-cases). A target that does not reach the API, or where the finding was ignored or turned off, is left out of `results`.

## package

`edgefit package <name> --format json`. It has its own `version`, bumped on a breaking change.

```json
{
  "version": 2,
  "package": "@scope/name",
  "resolved": "2.3.1",
  "checkedAt": "2026-09-30T12:00:00.000Z",
  "edgefit": "0.5.0",
  "data": { "workerd": "1.20261217.1", "bun": "1.5.0", "deno": "2.9.7" },
  "targets": ["workerd", "bun", "deno"],
  "summary": { "workerd": "pass", "bun": "pass", "deno": "warn" },
  "worst": { "workerd": { "subpath": "./node", "status": "fail" } },
  "worstExport": { "workerd": { "subpath": ".", "name": "createServer", "status": "warn" } },
  "skipped": [
    {
      "subpath": "./dist/index.js.map",
      "reason": "no target of this subpath is a script file (.map)"
    }
  ],
  "context": { "workerd": { "settings": "compatibility_date …", "notes": [] } },
  "entries": [
    {
      "subpath": ".",
      "specifier": "@scope/name",
      "results": {
        "workerd": {
          "status": "pass",
          "errors": 0,
          "warnings": 0,
          "exports": [
            {
              "name": "createServer",
              "level": "warning",
              "findings": [
                {
                  "api": "node:net.createServer",
                  "category": "mismatch",
                  "level": "warning",
                  "detail": "listen() works only on a port the platform declares"
                }
              ]
            }
          ]
        },
        "deno": {
          "status": "warn",
          "errors": 0,
          "warnings": 1,
          "findings": [
            {
              "api": "node:fs[<expression>]",
              "category": "unknown",
              "level": "warning",
              "detail": "cannot be checked statically: accessed with a computed property"
            }
          ]
        }
      }
    }
  ]
}
```

`status` is `pass`, `warn` (warnings only), `fail` (an error), `error` (the entry could not be checked, with a `message`) or `unchecked` (the entry needs a module that the package does not declare, with a `message`). `summary` is the status of the main entry for each target, or of the worst entry for a package without a checked main entry. `worst` names the worst entry of a target, and is only there when it is worse than `summary`. `main` is the subpath that decides `summary` when it was named with `--main`, and is left out otherwise. `findings` lists the findings that `errors` and `warnings` count, in the order that `edgefit check` prints them, with the same fields as an export finding. It is left out when there are none. A finding in `findings` can also have `location` (`{ file, line, column }`, relative to the temporary project of the package), `chain` (the import chain from the entry of the package) and `suggestion`, with the shapes of the `check` report. `location` is left out when the place is only in the entry file that edgefit writes, such as for an import of a native addon, and `chain` is then empty. The findings under `exports` do not have these fields. A native addon finding has the category `unsupported` and an `api` that starts with `native addon `. `exports` lists the findings that only some exports of the entry reach, by export. They do not change `status` or the counts. `worstExport` names the export with the worst findings among all entries of a target, with the status of its worst finding, and is only there when it is worse than `summary`. `skipped` lists the subpaths of `exports` that edgefit does not check, each as `{ subpath, reason }`. `reason` is a sentence for a person. A skipped subpath has no item in `entries`. edgefit skips a subpath when it maps only to files that are not script files, such as a sourcemap or a JSON file. See [How it works](/guide/packages#how-it-works) for the files that count as script files. `skipped` is only there when edgefit skips a subpath. It does not list a pattern such as `./*`, `./package.json`, or a subpath that the package blocks with `null`. It does not list a subpath that `--skip` removes, or that `--export` does not name. The `skipped` list of `check` is another list: it holds the runtimes that have no entry. `resolved` is the installed version, never the requested range.

The table's `results.json` lists one row per package with `name`, `file`, `resolved`, `summary`, `worst`, `worstExport`, `subpaths`, `durationMs` (the milliseconds of the check, with the install) when a run has timed the package, `main` when the row names one, and `error` when the package could not be installed or checked.

## diff

```json
{
  "version": 2,
  "targets": ["workerd"],
  "new": [],
  "fixed": [],
  "unchanged": [],
  "skipped": []
}
```

Each list holds findings in the same shape as `check`. `targets` are the head report's targets, and `skipped` is the head report's `skipped`: the targets left out because they have no entry. The text and GitHub output print them, so the Action's pull request comment shows them. A report written before `skipped` existed has none.
