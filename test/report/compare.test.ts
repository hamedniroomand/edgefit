import { describe, expect, it } from 'vite-plus/test';

import type { CheckResult, TargetReport } from '@/core/check.ts';
import { EdgefitError } from '@/errors.ts';
import { formatCompareText } from '@/report/compare-text.ts';
import { compareRows } from '@/report/compare.ts';
import type { Category, Finding, PackageInfo, TargetKey } from '@/types.ts';

const pg: PackageInfo = { name: 'pg', version: '8.0.0' };

function finding(api: string, category: Category, owner?: PackageInfo): Finding {
  return {
    category,
    level: 'error',
    api,
    target: 'workerd',
    message: `${api} is ${category}`,
    detail: `is ${category}`,
    package: owner,
    location: { file: 'src/index.ts', line: 1, column: 1 },
    otherLocations: [],
    chain: ['src/index.ts'],
  };
}

function report(key: TargetKey, parts: Partial<TargetReport>): TargetReport {
  return {
    target: { key, platform: key, conditions: [], data: '', settings: '', notes: [] },
    entries: ['src/index.ts'],
    modules: 1,
    findings: [],
    guarded: [],
    ignored: 0,
    supported: [],
    ...parts,
  };
}

const result: CheckResult = {
  root: '/project',
  skipped: [],
  reports: [
    report('workerd', {
      findings: [
        finding('node:fs.watch', 'unknown'),
        finding('node:fs.watch', 'unsupported', pg),
        finding('node:net.connect', 'mocked', pg),
      ],
      supported: [{ api: 'node:fs.readFile', package: undefined }],
    }),
    report('bun', {
      supported: [
        { api: 'node:fs.watch', package: undefined },
        { api: 'node:fs.readFile', package: undefined },
      ],
    }),
  ],
};

describe('compare rows', () => {
  it('lists APIs with a finding on any target, with every target that reaches them', () => {
    const rows = compareRows(result, { all: false });
    expect(rows.map(({ api, packages, results }) => ({ api, packages, results }))).toEqual([
      {
        api: 'node:fs.watch',
        packages: ['pg@8.0.0', 'your code'],
        results: { workerd: 'unsupported', bun: 'supported' },
      },
      { api: 'node:net.connect', packages: ['pg@8.0.0'], results: { workerd: 'mocked' } },
    ]);
  });

  it('keeps the findings behind a row', () => {
    expect(compareRows(result, { all: false })[0]?.findings).toHaveLength(2);
  });

  it('adds APIs every target supports with all', () => {
    expect(compareRows(result, { all: true }).map(row => row.api)).toEqual([
      'node:fs.readFile',
      'node:fs.watch',
      'node:net.connect',
    ]);
  });
});

describe('compare header', () => {
  const options = { color: false, all: false, verbose: false };

  it('names the entries once when every target checks the same ones', () => {
    const same: CheckResult = {
      root: '/project',
      skipped: [],
      reports: [report('workerd', {}), report('bun', {})],
    };
    expect(formatCompareText(same, options)).toContain('edgefit compare · entry src/index.ts');
  });

  it('names the entries of each target when they differ', () => {
    const differ: CheckResult = {
      root: '/project',
      skipped: [],
      reports: [
        report('workerd', {}),
        report('netlify-edge', { entries: ['netlify/a.ts', 'netlify/b.ts'] }),
      ],
    };
    const text = formatCompareText(differ, options);
    expect(text).toContain('  workerd: entry src/index.ts\n');
    expect(text).toContain('  netlify-edge: entries netlify/a.ts, netlify/b.ts\n');
  });
});

describe('compare text with a target that failed', () => {
  const failed: CheckResult = {
    ...result,
    reports: [report('bun', {})],
    failed: [{ key: 'workerd', message: 'no', error: new EdgefitError('no') }],
  };

  it('does not say that nothing was found, and names the target', () => {
    const text = formatCompareText(failed, { color: false, all: false, verbose: false });

    expect(text).not.toContain('No known incompatible');
    expect(text).toContain('This comparison is not complete. Not checked: workerd.');
    expect(text).toContain('0 errors, 0 warnings, not checked: workerd');
  });
});
