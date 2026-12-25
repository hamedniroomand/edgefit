---
'edgefit': patch
---

Report code from a string that reaches the `Function` constructor in another way, such as `Function.apply(this, list)`, `Function.call`, `Reflect.construct(Function, list)`, a `const` that holds `Function` or the constructor of an async function, or a condition between them. On `vercel-edge`, `Function.apply`, `Function.call`, `Reflect.construct` and a bound `Function` are now errors too. On `workerd` a package such as `handlebars` or `eta` now gets a warning, and your own code an error. The calls in `zod` and `core-js` that do not run or do not fail on Workers are listed as not reached. A check that passed before can now report an error.
