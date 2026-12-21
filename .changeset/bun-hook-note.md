---
'edgefit': patch
---

The note of the `async_hooks.createHook` finding on bun now says what Bun does: it calls `init` for `process.nextTick` callbacks, and no other hook. Before, it said that the hook is never called.
