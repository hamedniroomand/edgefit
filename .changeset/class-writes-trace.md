---
'edgefit': patch
---

Report fewer findings that an import cannot reach in CommonJS packages. These statements no longer count as a use of what they name when a module loads:

- a write into a class, such as `Foo.registry = new Map()` or `Foo.prototype.run = function () { … }`
- a call that extends a class, such as `mixin(Foo.prototype, Bar.prototype)`
- an object of modules, such as `const wrappers = { Page: require('./page.js') }`
- `const Foo = require('./foo.js').Foo`, which now asks for `Foo` only

For example, `import { VirtualConsole } from 'jsdom'` no longer reports `node:vm.runInContext` and `node:worker_threads.Worker`. They are listed under `JSDOM`.
