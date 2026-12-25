import { coverageOf, failingRows, formatGaps } from '@scripts/package-table/gaps.mjs';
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
