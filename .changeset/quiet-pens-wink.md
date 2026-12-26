---
'edgefit': patch
---

A use behind a `?.` after a global that the target lacks, such as `return globalThis.document?.querySelector('a')`, is now a warning and not an error. The message says that the expression gives `undefined`. It stays an error when the code reads a member of that value, calls it or destructures it.
