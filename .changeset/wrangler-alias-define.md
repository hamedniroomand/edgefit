---
'edgefit': patch
---

Apply `alias` and `define` of the wrangler config on `workerd`. An aliased module is checked in place of the module that it replaces, and code that a `define` removes is not checked. A `define` of `process.env.NODE_ENV` replaces the default `production`. A wrangler config whose `alias` or `define` is not a table of strings now fails the check, as wrangler does.
