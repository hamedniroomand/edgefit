---
'edgefit': patch
---

Map the Edge functions that `vercel build` writes for Next.js 16.5 back to their sources. Since 16.5, Turbopack writes the map of a chunk as an index map, and the map Vercel writes for the function leaves those chunks out, so the findings in `next` were reported in the build output and the guarded ones failed the check. edgefit now maps those lines through the map of the chunk that Next.js leaves in `.next`. `data/unreached.json` also covers `fast-set-immediate`, which an Edge route loads since Next.js 16.5.0: it only reads `setImmediate`, `clearImmediate` and `process.nextTick` there, and calls them only where the Edge runtime never runs it.
