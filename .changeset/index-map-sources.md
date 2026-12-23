---
'edgefit': patch
---

Read an index source map that lists its sources only in its sections, which the source map specification allows. Before, `edgefit check --built` stopped with a `TypeError` on a build output with such a map.
