---
'edgefit': patch
---

Follow the order of the code for a `let` that holds an options object: after `let o = options; o = {}; o.host = 'a'`, edgefit reads the keys of `options` again, since the change is of another object. A new value in a branch, a loop, a `try` or a function keeps the object in the name. A write such as `o ??= options` or `o ||= options` now counts as giving the name the object, so a change through it after that is seen.
