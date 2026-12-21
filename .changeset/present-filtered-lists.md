---
'edgefit': patch
---

Read a list that a function of another file keeps by presence, as `available-typed-arrays` does with `typeof g[name] === 'function'`. A read of the global object with a key from such a list, as in `new g[name]()` in `which-typed-array`, is now guarded where the global is missing, instead of a `globalThis[<expression>]` warning. `edgefit package is-typed-array` passes on every target.
