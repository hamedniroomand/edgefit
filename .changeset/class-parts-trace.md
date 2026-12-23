---
'edgefit': patch
---

Report fewer findings that an import cannot reach. These no longer count as a use of a class or a function when a module loads:

- a class with static fields or static blocks. Only the static parts run at load, and the methods wait until the class is used
- the `Foo` of a property such as `registry.is.Foo` or `this.Foo`
- in CommonJS, `Foo.OPEN = Foo.prototype.OPEN = 1` and `Object.defineProperties(Foo, { … })`
- in CommonJS, `exports.name = make(run)`, when `make` only returns a function
