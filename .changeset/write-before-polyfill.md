---
'edgefit': patch
---

A write that may leave a global missing, as in `globalThis.fetch = undefined`, now ends the checks of that global after it. So `globalThis.fetch ??= value`, `globalThis.fetch ?? value`, `globalThis.fetch || value` and `if (!globalThis.fetch)` no longer guard their code on a target that has `fetch`, because the code runs there. A value that is a function, an object or a literal other than `null` or `undefined` keeps the guard.
