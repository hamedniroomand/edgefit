---
'edgefit': patch
---

`vercel-edge` no longer takes `middleware.ts` as an entry in a project without Next.js, unless the file sets `runtime: 'edge'` or `.vercel/project.json` says that the project was created before 2026-09-01. Vercel's Routing Middleware runs on Node.js by default now, so these files gave false errors. The report says why the file is not checked. An older Vercel project may still run it on the Edge runtime: pass `--entry middleware.ts` to check it. Next.js projects are unchanged. edgefit also reads a `config` written with `satisfies` or `as const`.
