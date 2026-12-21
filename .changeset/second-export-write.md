---
'edgefit': patch
---

Check a CommonJS module in full when it writes the same export name twice with different values, as in `exports.X = a; exports.X(); exports.X = b;`. Before, only the last value counted, so a use of the first one at load time, such as `fs.watch` in `a`, was lost. Writing the same name again, or an inline function each time, keeps the module read by export.
