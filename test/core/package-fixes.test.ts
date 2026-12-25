import { describe, expect, it } from 'vite-plus/test';

import { check } from '@/core/check.ts';
import { findSuggestion, loadSuggestions } from '@/data/suggestions.ts';
import type { TargetKey } from '@/types.ts';
import { fixture } from '~/helpers.ts';

/** Stubs that make the calls of the real packages, so the check does not need them installed. */
async function fixLines(target: TargetKey, entry = 'src/index.js'): Promise<string[]> {
  const config = { targets: [target], entry };
  const [report] = (await check({ root: fixture('fix-lines-app'), config })).reports;
  return (report?.findings ?? []).map(
    finding => `${finding.api}: ${finding.suggestion?.text.split(' ').slice(0, 3).join(' ')}`,
  );
}

describe('the fixes for packages that fail on workerd', () => {
  it('prints one for each finding, also for a native addon', async () => {
    const lines = await fixLines('workerd');
    expect(lines.toSorted()).toEqual([
      'native addon bcrypt: bcrypt is a',
      'native addon sharp: sharp does not',
      'node:child_process.spawn: Workers cannot start',
      'node:child_process.spawnSync: sharp does not',
      'node:tls.connect: Workers have fetch',
      'node:vm.runInContext: jsdom does not',
    ]);
  });

  it('prints one for the findings of storage, scheduling and monitoring packages', async () => {
    const lines = await fixLines('workerd', 'src/storage.js');
    expect(lines.toSorted()).toEqual([
      "document: The Azure SDK's",
      'native addon better-sqlite3: better-sqlite3 is a',
      'native addon sqlite3: sqlite3 is a',
      'node:child_process.fork: To run code',
      'node:worker_threads.Worker: On Cloudflare Workers,',
    ]);
  });
});

describe('where these fixes do not belong', () => {
  it.each([
    ['netlify-edge', 'src/index.js'],
    ['vercel-edge', 'src/index.js'],
    ['netlify-edge', 'src/storage.js'],
    ['vercel-edge', 'src/storage.js'],
  ] as const)('gives none of them for %s in %s', async (target, entry) => {
    const [onWorkers, lines] = await Promise.all([
      fixLines('workerd', entry),
      fixLines(target, entry),
    ]);
    expect(lines).not.toEqual([]);
    expect(lines.filter(line => onWorkers.includes(line))).toEqual([]);
  });

  it.each([
    ['undici', 'node:child_process.exec'],
    ['sharp', 'node:fs.watch'],
    ['jsdom', 'node:tls.connect'],
    ['@sentry/core', 'document.querySelector'],
    ['node-cron', 'node:worker_threads.Worker'],
  ])('keeps the fix of %s away from %s', (name, api) => {
    const found = findSuggestion(loadSuggestions(), { api, package: name, target: 'workerd' });
    expect(found?.text ?? '').not.toMatch(
      /fetch built in|sharp does|jsdom does|@sentry.cloudflare|Cron Trigger/u,
    );
  });
});
