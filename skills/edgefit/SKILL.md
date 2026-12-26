---
name: edgefit
description: Check with the edgefit CLI that code and npm packages run on Cloudflare Workers, Bun, Deno, Netlify Edge or Vercel Edge. Use before you add a dependency to a project that deploys to one of them, after you change its dependencies, entry file or deploy config, and when a deploy fails with an error about a Node.js module or global scope.
---

# edgefit

edgefit reads the code of a project and of its dependencies, and lists the Node.js and Web APIs that a target does not fully support. It does not run the code. Run each command in the project root.

The targets are `workerd` (Cloudflare Workers), `bun`, `deno`, `deno-deploy`, `netlify-edge` and `vercel-edge`. In the commands below, `<target>` is the one that the project deploys to.

## Before you add a dependency

```sh
npx edgefit package <name> --target <target> --format json
```

`<name>` can be `name` or `name@version`. The command needs the network. It checks the published package with every export used, and it does not read the config of the project.

- `summary.<target>` is `pass`, `warn`, `fail` or `error`. `fail` means an error-level finding. `error` means that the check could not run, so it is not a pass.
- `worst` and `worstExport` name a subpath or an export that is worse than `summary`. Read them, also when `summary` is `pass`.
- `entries[].results.<target>` has the `findings` of a subpath, and of each of its `exports`. A subpath with the `status` `unchecked` was not checked, and it does not change `summary`.
- `context.<target>.notes` and `entries[].results.<target>.notes` say what to know about the result.

A finding in `findings` can have a `suggestion`, with `location` and the import `chain`. A finding under `exports` has none. When the project imports a part that fails, tell the user before you add the package.

## After a change

```sh
npx edgefit check --format json
```

Without `--target`, `check` uses the `targets` of the edgefit config, and `workerd` when there are none. When the project deploys elsewhere and the config does not say so, name the target:

```sh
npx edgefit check --target <target> --format json
```

- `targets[].findings` lists each problem, with `level`, `api`, `package`, `location` and the import `chain`.
- A warning with `givesUndefined` is a use behind a `?.` after a global that the target lacks. It does not run and gives `undefined`. It does not fail the check, so read the code around it for what takes that value.
- `targets[].notes` says what to know about the result. Tell the user what matters.
- `skipped` and `failed` list targets that were not checked. Do not report them as passed.

To see what your change did, write one report before the change and one after it, then compare them:

```sh
npx edgefit check --format json > base.json
# make the change
npx edgefit check --format json > head.json
npx edgefit diff base.json head.json --format json
```

Use the same `--target` and the same edgefit version for both reports. `diff` lists `new`, `fixed` and `unchanged` findings, and exits with `1` when there is a new error. Delete the two files after.

## When a deploy fails

Run `check` for the target of the deploy. Look for the finding whose `api` matches the module or the call in the error. When no finding matches, say so. Do not say that the deploy will work.

## Choosing a runtime

```sh
npx edgefit compare --format json
```

It compares `workerd`, `bun` and `deno`. Name other targets as arguments:

```sh
npx edgefit compare workerd vercel-edge --format json
```

Each item of `apis` is an API with a problem on at least one target. `results.<target>` is `supported` or a category: `unsupported`, `mocked`, `mismatch`, `web` or `unknown`. A target that is not in `results` does not reach the API, or the finding is ignored. Then run `check --target` for the runtime you choose, for the levels and the notes.

## Exit codes

| Code | Meaning                                                             |
| ---- | ------------------------------------------------------------------- |
| `0`  | No error-level findings.                                            |
| `1`  | Error-level findings. For `package`, also a check that did not run. |
| `2`  | Invalid arguments or config, or edgefit cannot resolve the project. |
| `3`  | An unexpected error in edgefit. It is a bug.                        |

With `--format json`, an exit code of `2` or `3` comes with `error.kind`, `error.message` and often `error.hint` on stdout. For `input`, follow the hint. For `internal`, do not change the code of the project. Tell the user. When only some targets could not be checked, the output is a report with a `failed` list.

## Rules

- Use `suggestion` in a finding of `check` when it is there. Its `kind` is `replace`, `setting` or `change`, and `source` links to the proof.
- When there is no `suggestion`, edgefit does not know a fix. Do not guess one. Tell the user.
- Add an `ignore` rule only when the user confirms that the finding is safe. Give a `reason`. Never ignore a finding to make the exit code `0`.
- Do not call a result of `0` safe. It means that edgefit found no error.

An ignore rule goes in the edgefit config file, such as `edgefit.config.ts`:

```ts
export default {
  ignore: [{ package: 'chokidar', api: 'node:fs.watch', reason: 'only the dev server uses it' }],
};
```

More: <https://edgefit.kitdev.space/guide/assistants>
