---
'edgefit': patch
---

A call in `bullmq` that runs only when a processor is a file path, and the `gcloud` and executable calls of `google-auth-library`, are now warnings that say when they run, not errors. So `bullmq`, `@google-cloud/storage` and `firebase-admin/auth` pass `edgefit check` on Workers. `diff` also counts an error as new when the base report had it only as a warning. `compare` shows `conditional` for such a warning.
