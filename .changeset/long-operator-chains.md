---
'edgefit': patch
---

A file with a long chain of an operator, such as a long string that is built with `+`, no longer stops the check with `RangeError: Maximum call stack size exceeded`. A large file such as `typescript.js` no longer takes minutes. A file whose code is still too deep to read, such as a very long chain of calls, is reported as one that cannot be checked.
