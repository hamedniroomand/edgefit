---
'edgefit': patch
---

Read a computed key over a list of strings that another file exports as `module.exports = ['a', 'b']`, through `require`, and over a list walked with the `for-each` package, as in `forEach(list, name => globalThis[name])`. Before, each of these gave a `<expression>` warning; now each string is checked by name.
