import { describe, expect, it } from 'vite-plus/test';

import { check } from '@/core/check.ts';
import { findSuggestion, loadSuggestions } from '@/data/suggestions.ts';
import type { TargetKey } from '@/types.ts';
import { fixture } from '~/helpers.ts';

/** Stubs that make the calls of the real packages, so the check does not need them installed. */
async function fixLines(target: TargetKey): Promise<string[]> {
  const config = { targets: [target], entry: 'src/index.js' };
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

  it.each(['netlify-edge', 'vercel-edge'] as const)('gives none of them for %s', async target => {
    const [onWorkers, lines] = await Promise.all([fixLines('workerd'), fixLines(target)]);
    expect(lines).not.toEqual([]);
    expect(lines.filter(line => onWorkers.includes(line))).toEqual([]);
  });

  it.each([
    ['undici', 'node:child_process.exec'],
    ['sharp', 'node:fs.watch'],
    ['jsdom', 'node:tls.connect'],
  ])('keeps the fix of %s away from %s', (name, api) => {
    const found = findSuggestion(loadSuggestions(), { api, package: name, target: 'workerd' });
    expect(found?.text ?? '').not.toMatch(/fetch built in|sharp does|jsdom does/u);
  });
});
