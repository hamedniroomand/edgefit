---
'edgefit': patch
---

The `workerd` target reads `cloudflare.config.ts`, the config of Cloudflare's `cf` CLI, for the entry, the compatibility date and the flags. It wins over a wrangler config, and `--env <name>` gives its mode. edgefit runs this file, with everything that it imports.
