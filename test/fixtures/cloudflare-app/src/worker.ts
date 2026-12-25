import { readFileSync } from 'node:fs';

export default {
  fetch: () => new Response(readFileSync('/bundle/worker.js', 'utf8')),
};
