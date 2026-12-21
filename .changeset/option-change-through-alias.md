---
'edgefit': patch
---

See a change of an options object through another name for it, such as `const o = options; o.host = 'a'`, or through a name that may hold it, such as `const o = other || options`. edgefit then reads no keys of the object, as it already did for a change through the object's own name. A destructuring into a member, such as `[options.host] = ['a']`, counts too.
