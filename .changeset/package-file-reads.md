---
'edgefit': patch
---

Report a read of a file that a package ships, such as `fs.readFileSync(path.join(__dirname, 'style.css'))` in `jsdom`, as an error on workerd and netlify-edge. The deployed code there is the bundle, which holds no other file of the package, so the read fails with `ENOENT`. The finding is `node:fs.readFileSync(<package file>)`. Bun, Deno and Deno Deploy give no finding, and on vercel-edge the finding for `node:fs` covers it.
