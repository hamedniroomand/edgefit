---
'edgefit': patch
---

Report fewer findings that an import cannot reach in CommonJS packages that make an instance when they load and only keep it, such as `exports.caches = new CacheStorage()` or `if (getAgent() === undefined) setAgent(new Agent())`. The constructor counts at load. The methods count with the export, or with the functions that read the instance.
