---
'edgefit': patch
---

An import from `http://` or `https://` is an `unsupported` error on `workerd`, `bun` and `vercel-edge`, which do not load a module from a URL. It was an `unknown` warning, so `edgefit check` passed a Worker that does not start. The Deno targets and `netlify-edge` keep `unknown`.
