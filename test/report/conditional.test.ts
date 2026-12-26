import { describe, expect, it } from 'vite-plus/test';

import type { CheckResult } from '@/core/check.ts';
import { compareRows } from '@/report/compare.ts';
import { diffFails, diffReports } from '@/report/diff.ts';
import { annotation } from '@/report/github.ts';
import type { JsonReport } from '@/report/json.ts';
import { formatText } from '@/report/text.ts';
import type { Finding } from '@/types.ts';
import { makeFinding } from '~/helpers.ts';

const condition = {
  when: 'a processor is a file path',
  reason: 'A function runs in the same isolate.',
  source: 'https://example.com/worker',
};
const chokidar = { name: 'chokidar', version: '4.0.1' };
const fork = makeFinding('node:child_process.fork', {
  level: 'warning',
  condition,
  package: chokidar,
});
const error = makeFinding('node:child_process.fork', { package: chokidar });

const info = {
  key: 'workerd' as const,
  platform: 'workerd',
  conditions: [],
  data: '',
  settings: '',
  notes: [],
};

const resultOf = (findings: Finding[]): CheckResult => ({
  root: '/project',
  skipped: [],
  reports: [
    {
      target: info,
      entries: ['src/index.ts'],
      modules: 1,
      findings,
      guarded: [],
      ignored: 0,
      supported: [],
    },
  ],
});

const report = (finding: Finding): JsonReport => ({
  version: 2,
  targets: [{ key: 'workerd', entries: [], findings: [finding] }],
  skipped: [],
});

describe('a warning in code that runs only in some cases', () => {
  it('counts as a warning, with the reason and the link', () => {
    const text = formatText(resultOf([fork]), { color: false });
    expect(text).toContain('not always run: A function runs in the same isolate.');
    expect(text).toContain('see https://example.com/worker');
    expect(text).toContain('0 errors, 1 warning');
  });

  it('is a warning annotation with the link', () => {
    expect(annotation(fork)).toMatch(/^::warning /u);
    expect(annotation(fork)).toContain('see https://example.com/worker');
  });

  it('has its own cell in compare', () => {
    const rows = compareRows(resultOf([fork]), { all: false });
    expect(rows[0]?.results).toEqual({ workerd: 'conditional' });
  });

  it.each([
    ['unsupported', 'unsupported'],
    ['mismatch', 'mismatch'],
    ['unknown', 'conditional'],
  ] as const)('beside a finding that is %s, gives the cell %s', (category, cell) => {
    const other = makeFinding('node:child_process.fork', { category });
    const rows = compareRows(resultOf([fork, other]), { all: false });
    expect(rows[0]?.results).toEqual({ workerd: cell });
  });
});

describe('diff of a warning and an error of one API', () => {
  it('reports an error that the base has only as a warning as new', () => {
    const diff = diffReports(report(fork), report(error));
    expect(diff.added).toHaveLength(1);
    expect(diff.unchanged).toEqual([]);
    expect(diffFails(diff, 'new-errors')).toBe(true);
  });

  it('reports an error that becomes a warning as fixed, with a new warning', () => {
    const diff = diffReports(report(error), report(fork));
    expect(diff.added.map(finding => finding.level)).toEqual(['warning']);
    expect(diff.fixed.map(finding => finding.level)).toEqual(['error']);
    expect(diffFails(diff, 'errors')).toBe(false);
  });
});
