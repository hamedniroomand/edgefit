---
'edgefit': patch
---

`workerd`, `bun` and `vercel-edge` apply the import map and the `npm:` and `jsr:` specifiers of `deno.json` to imports that they cannot resolve themselves, with a note in the report. `edgefit compare` no longer says that nothing was found when a target could not be checked. A module that is imported from a URL is now an `unknown` warning on every target, because edgefit does not read it.
