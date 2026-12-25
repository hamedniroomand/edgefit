---
description: 'Use edgefit with a coding assistant: what to run, how to read the output, exit codes and findings, and instructions to put in your project.'
---

# Use with a coding assistant

A coding assistant can run edgefit and act on the result. This page tells the assistant, and the person who sets it up, what to run and how to read the output.

## Install the skill

The repository has a [skill](https://github.com/hamedniroomand/edgefit/blob/main/skills/edgefit/SKILL.md) with the content of this page. An agent that supports skills reads one line of its description, and loads the rest only when the task fits.

For Claude Code, run this in the root of your project:

```sh
mkdir -p .claude/skills/edgefit
curl -fsSL https://raw.githubusercontent.com/hamedniroomand/edgefit/main/skills/edgefit/SKILL.md -o .claude/skills/edgefit/SKILL.md
```

Commit the file to share it with your team. To have it in all your projects, use `~/.claude/skills/edgefit` instead.

The [`skills`](https://github.com/vercel-labs/skills) CLI, which is not part of edgefit, installs the same file:

```sh
npx skills add hamedniroomand/edgefit --skill edgefit --agent claude-code --yes
```

It also writes `skills-lock.json` in your project. Run a command again to get a newer text.

For an agent without skills, use the [text block](#instructions-for-your-project) below.

## When to run edgefit

Run edgefit in these cases:

- Before you say that a change works on an edge runtime.
- After you add or update a dependency in a project that deploys to the edge.
- After you change the entry file, the build config or the deploy config.

Do not run it for a change that does not touch imports, dependencies or config.

## Which command to run

Before you add a dependency, check the package:

```sh
npx edgefit package <name> --target <target> --format json
```

After a change, check the project:

```sh
npx edgefit check --format json
```

The output is a [JSON report](/reference/json) with a fixed [schema](https://edgefit.kitdev.space/schema/report-v2.json). It has the same content as the text report. To check one target, name it:

```sh
npx edgefit check --target <target> --format json
```

To see what a change did, write a report before the change and one after it, then compare them:

```sh
npx edgefit check --format json > base.json
# make the change
npx edgefit check --format json > head.json
npx edgefit diff base.json head.json --format json
```

To choose a runtime, compare them. `workerd`, `bun` and `deno` are compared without arguments:

```sh
npx edgefit compare --format json
npx edgefit compare workerd vercel-edge --format json
```

The [package report](/reference/json#package) has a `summary` for each target. Read `worst` and `worstExport` too, and do not read `error` or `unchecked` as a pass.

## Exit codes

| Code | Meaning                                                             |
| ---- | ------------------------------------------------------------------- |
| `0`  | No error-level findings.                                            |
| `1`  | Error-level findings. Read the report.                              |
| `2`  | Invalid arguments or config, or edgefit cannot resolve the project. |
| `3`  | An unexpected error in edgefit. It is a bug.                        |

A warning does not change the exit code. `package` also exits with `1` when a check could not run. A result of `0` does not mean that the project is safe. It means edgefit found no error. See [limitations](/guide/limitations).

With `--format json`, exit codes `2` and `3` print an [error document](/reference/json#errors) on stdout, with `kind`, `message` and often a `hint`. For `input`, follow the hint. For `internal`, do not change the code of the project. Tell the user.

## Read a finding

Each finding has an `id`. The `id` is the same in every run for the same target, category, API and owner. Use it to follow one finding across runs. The same `id` can be in `findings` and in `guarded` when some uses of the API have a guard and some do not.

If a finding has a `suggestion`, it is a structured field. Its `kind` is `replace`, `setting` or `change`. For `replace`, `package` names the package to use. For `setting`, `setting` gives the key and the value. `source` links to the proof of the fix.

If a finding has no `suggestion`, edgefit does not know a fix. Do not guess one. Tell the user.

## Ignore a finding

Ignore a finding only when the user confirms that it is safe. Add a rule with a reason to the config file:

```ts
export default defineConfig({
  ignore: [
    { package: 'chokidar', api: 'node:fs.watch', reason: 'only imported by the dev server' },
  ],
});
```

Never ignore a finding to make the exit code `0`. See [ignoring findings](/guide/configuration#ignoring-findings).

## Instructions for your project

Copy this text into the instruction file of your project, such as `AGENTS.md` or `CLAUDE.md`:

```md
## Edge runtime checks

This project deploys to the edge. Use edgefit to check it.

- Before you add a dependency, run `npx edgefit package <name> --target <target> --format json`. Read `summary`, `worst` and `worstExport`.
- Run `npx edgefit check --format json` after you add or update a dependency, change the entry file or the deploy config, or when a deploy fails. Add `--target <target>` when the edgefit config does not name the target you deploy to.
- To choose a runtime, run `npx edgefit compare --format json`.
- Exit code `1` means error-level findings. Fix them or tell the user. Do not hide them.
- Exit code `2` means edgefit could not run the check. Read `error.message` and `error.hint`.
- Exit code `3` means a bug in edgefit. Do not change the code for it. Tell the user.
- Use `suggestion` in a finding when it is present. If it is absent, do not guess a fix.
- Ignore a finding only when the user confirms it. Add the rule to the edgefit config with a `reason`.
- A result of `0` does not prove that the project is safe.
```
