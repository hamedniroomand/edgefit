---
'edgefit': patch
---

Guard a signal handler whose event comes from a `const` list that the code only walks, as in `const signals = ['SIGINT', 'SIGTERM']; signals.forEach(signal => process.on(signal, shutdown))`. Before, the code of `shutdown` stayed a finding on Cloudflare Workers and Vercel Edge. Any other use of the name, such as `signals.push('exit')`, an argument of a call or an export, keeps the findings.
