---
'edgefit': patch
---

Count the `this` reads of a function that a CommonJS getter export only returns, as SWC writes each export (`_export(exports, { other: function () { return other; } })`), and as `Object.defineProperty(exports, 'other', { get })` and `exports.__defineGetter__` can. `lib.other()` that calls `this.used()` now keeps the findings of `used`.
