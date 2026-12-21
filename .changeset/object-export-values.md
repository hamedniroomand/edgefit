---
'edgefit': patch
---

Read `module.exports = { … }` by export when a value is a call or another computed value, such as `Symbol('close')` or `Object.freeze([…])`, as `exports.name = value` already was. The value counts when the module loads. This makes `undici/lib/core/util.js` and `undici/lib/core/symbols.js` traceable. A `this` read in a function inside such a value, as in `exports.a = wrap(function () { return this.b(); })`, now counts as a read of the exports, so `b` is kept.
