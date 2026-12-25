---
'edgefit': patch
---

Report a call that Workers does not allow in global scope, such as `crypto.randomUUID()`, `setTimeout()` or `await fetch()` at the top of a module, as `unsupported` on `workerd`. The Worker does not start with such a call, and `wrangler deploy --dry-run` does not tell you. The same call in a handler gives no finding. A check that passed before can now report an error.
