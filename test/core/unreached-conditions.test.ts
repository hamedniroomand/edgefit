import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

import { collectFindings, defaultLevels } from '@/core/findings.ts';
import type { FindingOptions, ModuleUsages } from '@/core/findings.ts';
import { loadUnreached } from '@/data/unreached.ts';
import type { UnreachedEntry } from '@/data/unreached.ts';
import { makeUsage, stubTarget } from '~/helpers.ts';

const file = 'node_modules/bullmq/dist/esm/classes/child.js';
const entry: UnreachedEntry = {
  package: 'bullmq',
  versions: { min: '6.0.0', max: '6.9.2' },
  file: 'dist/esm/classes/child.js',
  apis: ['node:child_process', 'node:child_process.fork'],
  when: 'a processor is a file path',
  target: 'workerd',
  reason: 'A processor function runs in the same isolate.',
  source: 'https://example.com/worker',
};

const fork = makeUsage(
  { module: 'child_process', path: ['fork'] },
  { location: { file, line: 1, column: 10 } },
);

const module = (usages = [fork], name = file): ModuleUsages => ({
  file: name,
  package: { name: 'bullmq', version: '6.9.2' },
  chain: ['index.js', 'bullmq'],
  usages,
});

const options: FindingOptions = {
  target: stubTarget({
    child_process: { status: 'unsupported', note: 'throws' },
    'child_process.fork': { status: 'unsupported', note: 'throws' },
  }),
  levels: defaultLevels,
  ignore: [],
  unreached: [entry],
};

describe('a finding in code that runs only in some cases', () => {
  it('is a warning that says when the code runs, and is not guarded', () => {
    const { findings, guarded } = collectFindings([module()], options);
    expect(guarded).toEqual([]);
    expect(findings).toMatchObject([
      {
        level: 'warning',
        category: 'unsupported',
        condition: { when: entry.when, reason: entry.reason, source: entry.source },
      },
    ]);
    expect(findings[0]?.detail).toMatch(/\(runs only when a processor is a file path\)$/u);
    expect(findings[0]?.message).toContain('runs only when a processor is a file path');
    expect(findings[0]?.unreached).toBeUndefined();
  });

  it('stays guarded, with no condition, when the code checks for the API', () => {
    const checked = module([{ ...fork, guarded: true }]);
    const target = stubTarget({ 'child_process.fork': { status: 'unsupported', absent: true } });
    const { findings, guarded } = collectFindings([checked], { ...options, target });
    expect(findings).toEqual([]);
    expect(guarded).toHaveLength(1);
    expect(guarded[0]?.condition).toBeUndefined();
    expect(guarded[0]?.message).not.toContain('runs only when');
  });

  it('is left out when the config turns the category off', () => {
    const levels = { ...defaultLevels, unsupported: 'off' as const };
    expect(collectFindings([module()], { ...options, levels }).findings).toEqual([]);
  });
});

describe('an error of the same API with no condition', () => {
  it('stays an error in another file of the package, beside the warning', () => {
    const other = 'node_modules/bullmq/dist/esm/classes/other.js';
    const usage = makeUsage(
      { module: 'child_process', path: ['fork'] },
      { location: { file: other, line: 2, column: 1 } },
    );
    const unconditional = module([usage], other);
    for (const modules of [
      [module(), unconditional],
      [unconditional, module()],
    ]) {
      const { findings } = collectFindings(modules, options);
      const found = findings.map(({ level, location }) => [level, location.file]);
      expect(found).toEqual([
        ['error', other],
        ['warning', file],
      ]);
      expect(findings.find(finding => finding.level === 'error')?.condition).toBeUndefined();
    }
  });

  it('does not hide an error about the module that the entry does not list', () => {
    const load = makeUsage(
      { module: 'child_process', path: [] },
      { location: { file, line: 1, column: 1 } },
    );
    const only = [{ ...entry, apis: ['node:child_process.fork'] }];
    const { findings } = collectFindings([module([load, fork])], { ...options, unreached: only });
    expect(findings.map(finding => [finding.api, finding.level])).toEqual([
      ['node:child_process', 'error'],
      ['node:child_process.fork', 'warning'],
    ]);
  });
});

describe('the shipped entries with a condition', () => {
  const conditional = loadUnreached().filter(item => item.when !== undefined);

  it('say one condition for each package, target and member', () => {
    const conditions = new Map<string, Set<string>>();
    for (const item of conditional) {
      for (const api of item.apis.filter(name => name.includes('.'))) {
        const key = `${item.package} ${item.target} ${api}`;
        conditions.set(key, (conditions.get(key) ?? new Set()).add(item.when ?? ''));
      }
    }
    expect(conditions.size).toBeGreaterThan(0);
    for (const [key, found] of conditions) {
      expect([key, found.size]).toEqual([key, 1]);
    }
  });
});

function dataWith(overrides: Record<string, unknown>): string {
  const directory = mkdtempSync(path.join(tmpdir(), 'edgefit-conditions-'));
  writeFileSync(
    path.join(directory, 'unreached.json'),
    JSON.stringify({ version: 1, entries: [{ ...entry, ...overrides }] }),
  );
  return directory;
}

describe('the condition of an entry', () => {
  it.each([
    ['a blank condition', { when: ' ' }, 'when must be a text'],
    ['a condition that is not text', { when: 1 }, 'when must be a text'],
    ['a condition and options', { when: 'x', options: ['http2'] }, '`when` or `options`, not both'],
  ])('rejects %s', (_name, overrides, message) => {
    expect(() => loadUnreached(dataWith(overrides))).toThrow(message);
  });
});
