---
'edgefit': patch
---

Report two code forms that hid a finding. A list that a method changes, as in `names.push('watch')`, is no longer read as its first strings, so `fs[name]` in a loop over it gives the `unknown` warning. A static member that a class inherits from a runtime class, as in `class Link extends URL {}` and then `Link.createObjectURL(blob)`, is checked as `URL.createObjectURL`.
