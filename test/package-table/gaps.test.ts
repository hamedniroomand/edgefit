import { coverageOf, failingRows, formatGaps, rowResult } from '@scripts/package-table/gaps.mjs';
import { describe, expect, it } from 'vite-plus/test';

describe('the rows of the table without a suggested fix', () => {
  it('reads only the rows that fail on workerd', () => {
    const packages = [
      { name: 'a', summary: { workerd: 'fail' } },
      { name: 'b', summary: { workerd: 'warn', bun: 'fail' } },
      { name: 'c' },
    ];
    expect(failingRows({ packages }).map(row => row.name)).toEqual(['a']);
  });

  it('counts the errors that have a fix, and no warning', () => {
    const findings = [
      { level: 'error', suggestion: { text: 'x' } },
      { level: 'error' },
      { level: 'warning', suggestion: { text: 'y' } },
    ];
    expect(coverageOf({ targets: [{ findings }] })).toEqual({ errors: 2, fixed: 1 });
  });
});

describe('the report of the gaps', () => {
  it('names the problem of a row that has no report', () => {
    const report = JSON.stringify({ targets: [{ findings: [{ level: 'error' }] }] });
    const failed = JSON.stringify({ version: 2, error: { kind: 'input', message: 'No entry' } });
    const stderr = 'edgefit: No entry\n  more';
    expect(rowResult('a', { stdout: report, stderr: '' })).toEqual({
      name: 'a',
      errors: 1,
      fixed: 0,
    });
    expect(rowResult('b', { stdout: failed, stderr })).toEqual({
      name: 'b',
      problem: 'edgefit: No entry',
    });
    expect(rowResult('c', { stdout: '', stderr: '' })).toEqual({ name: 'c', problem: 'no result' });
  });

  it('lists the rows with no fix, with part of one, and with no result', () => {
    const text = formatGaps([
      { name: 'none', errors: 2, fixed: 0 },
      { name: 'some', errors: 2, fixed: 1 },
      { name: 'all', errors: 1, fixed: 1 },
      { name: 'broken', problem: 'no result' },
    ]);
    expect(text).toBe(
      [
        '4 rows fail on workerd',
        '',
        'No suggested fix (1)',
        '  none: 0 of 2 errors have a fix',
        '',
        'Partly covered (1)',
        '  some: 1 of 2 errors have a fix',
        '',
        'Not checked (1)',
        '  broken: no result',
      ].join('\n'),
    );
  });
});
