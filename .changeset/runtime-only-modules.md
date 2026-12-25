---
'edgefit': patch
---

Report an import of `bun`, `bun:*` or `cloudflare:*` on a target that lacks the module, such as `bun:sqlite` on Workers or `cloudflare:sockets` on Bun. Before, these imports gave no finding, although the build or the load fails. A runtime check, a `try` with a `catch` or `.catch()` guards a load, except where the build fails: wrangler cannot build a `require()` or `import()` of `bun:sqlite` that only a runtime check protects. A package named `bun` in `node_modules` is now resolved on a target other than Bun.
