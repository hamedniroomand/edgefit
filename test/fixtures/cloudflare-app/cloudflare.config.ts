import { defineConfig } from 'cf/config';

import * as entrypoint from './src/worker.ts' with { type: 'cf-worker' };

export default defineConfig(({ mode }) => ({
  worker: {
    name: 'fixture-cloudflare-app',
    entrypoint,
    compatibilityDate: mode === 'legacy' ? '2024-01-01' : '2026-04-24',
    compatibilityFlags: mode === 'legacy' ? [] : ['nodejs_compat'],
  },
}));
