---
'edgefit': minor
---

Report a bare read of `Deno` or `Bun` in a function of your own code as `unsupported` on every target that lacks the global, such as `Deno.env.get` in a fetch handler on Workers. Checks such as `typeof Deno !== 'undefined'`, guard clauses and `try` with a `catch` still guard it. Code in packages is checked as before. Bun now lacks a `Deno` global, and Deno and Deno Deploy lack a `Bun` global.
