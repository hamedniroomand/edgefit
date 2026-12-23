---
'edgefit': patch
---

Bump the workerd data to 1.20261217.1, with compatibility date 2026-12-17, and the Bun data to 1.5.0.

- On workerd, `fs.mkdtempDisposableSync`, `fs.promises.mkdtempDisposable`, `bytes` of `stream/consumers`, `url.URLPattern` and `url.fileURLToPathBuffer` now exist. `perf_hooks.createHistogram`, `module.wrap`, `v8.isStringOneByteRepresentation`, `util._errnoException` and `util._exceptionWithHostPort` now work. A use of them is no longer reported.
- On Bun, `util.diff` and `resolveTlsa` of `dns` and `dns/promises` now exist, and `module.syncBuiltinESMExports` now works.
- On Bun, `node:repl` and `node:trace_events` are no longer reported as stubs. They work on Bun 1.4.4 too, so those findings were wrong.
- The Vercel Edge data follows Vercel's documentation of 2026-12-14. No result changes.
