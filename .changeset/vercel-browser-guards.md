---
'edgefit': patch
---

Report a use of `window`, `document`, `HTMLAnchorElement`, `Deno` and `Bun` on `vercel-edge`, as on `workerd`. The production witness shows that Vercel middleware and edge functions both lack them. `globalThis.document.title` is now a finding when no check protects it, and so is `Deno.version` when it runs as the module loads. Code behind a check such as `typeof window !== 'undefined'` stays guarded.
