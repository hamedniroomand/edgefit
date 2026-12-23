---
'edgefit': patch
---

Report fewer findings that an import cannot reach in CommonJS packages whose modules add functions to a shared object, such as `registry.handlers.open = function () { … }` or `registry.handlers.open = registry.list([{ run: () => … }])`. The functions count with the module that adds them, or with the code that reads the key. For example, `errors` and `Headers` from `undici` no longer report `node:http2.connect`.
