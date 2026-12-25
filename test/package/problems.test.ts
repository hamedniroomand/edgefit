import { describe, expect, it } from 'vite-plus/test';

import { checkPackage } from '@/package/check-package.ts';
import type { EntryFinding, EntryStatus, PackageResult } from '@/package/result.ts';
import { formatPackageText } from '@/package/text.ts';
import { fixture, packageFlowTimeout } from '~/helpers.ts';

const finding = (api: string, parts: Partial<EntryFinding> = {}): EntryFinding => ({
  api,
  category: 'unsupported',
  level: 'error',
  detail: 'is not there',
  location: { file: `node_modules/p/${api}.js`, line: 3, column: 5 },
  chain: ['p', 'dep'],
  ...parts,
});

const cell = (findings: EntryFinding[]): EntryStatus => {
  const errors = findings.filter(item => item.level === 'error').length;
  return { status: 'fail', errors, warnings: findings.length - errors, findings };
};

function textOf(entries: Record<string, EntryStatus>, verbose = false): string {
  const result: PackageResult = {
    version: 2,
    package: 'p',
    resolved: '1.0.0',
    checkedAt: '2026-01-01T00:00:00.000Z',
    edgefit: '0.5.0',
    data: {},
    targets: ['workerd'],
    summary: { workerd: 'fail' },
    context: {},
    entries: Object.entries(entries).map(([subpath, status]) => ({
      subpath,
      specifier: 'p',
      results: { workerd: status },
    })),
  };
  return formatPackageText(result, { color: false, verbose });
}

const seven = [
  finding('w1', { level: 'warning', category: 'mismatch' }),
  ...['e1', 'e2', 'e3', 'e4', 'e5', 'e6'].map(api => finding(api)),
];

describe('the findings of an entry that does not pass', () => {
  it('prints each with its category, API and detail, and the fix on the next line', () => {
    const suggestion = {
      kind: 'change' as const,
      text: 'Do it at build time.',
      target: 'workerd' as const,
      source: 'https://example.com',
    };
    const text = textOf({ '.': cell([finding('node:fs.watch', { suggestion })]) });
    expect(text).toContain(
      '  . on workerd: 1 error, 0 warnings\n    unsupported  node:fs.watch  is not there\n      fix: Do it at build time.\n',
    );
    expect(text).not.toContain('edgefit check` on a project');
    expect(text).not.toContain('only in');
    expect(text).not.toContain('node_modules/p/');
  });

  it('shows 5 of a target, errors first, and counts the rest', () => {
    const text = textOf({ '.': cell(seven) });
    expect(text).toContain('. on workerd: 6 errors, 1 warning');
    expect(text.match(/is not there/gu)).toHaveLength(5);
    expect(text).toContain('unsupported  e5');
    expect(text).not.toContain('unsupported  e6');
    expect(text).not.toContain('mismatch  w1');
    expect(text).toContain('    and 2 more, use --verbose\n');
  });

  it('lists all of them with the file and the chain with verbose', () => {
    const text = textOf({ '.': cell(seven) }, true);
    expect(text.match(/is not there/gu)).toHaveLength(7);
    expect(text).toContain('      node_modules/p/e6.js:3:5\n      via p > dep\n');
    expect(text.indexOf('unsupported  e6')).toBeLessThan(text.indexOf('mismatch  w1'));
    expect(text).not.toContain('more, use --verbose');
  });
});

describe('a cause that several subpaths share', () => {
  it('prints a finding of several subpaths once, and names the ones of the others', () => {
    const shared = finding('shared');
    const text = textOf({
      '.': cell([shared]),
      './a': cell([shared, finding('own')]),
      './b': cell([shared]),
    });
    expect(text).toContain('  ., ./a, ./b on workerd: 2 errors, 0 warnings\n');
    expect(text.match(/unsupported {2}shared/gu)).toHaveLength(1);
    expect(text).toContain('unsupported  own  is not there\n      only in ./a\n');
    expect(text.match(/only in/gu)).toHaveLength(1);
  });

  it('says in how many places a finding is that it prints once, so the counts add up', () => {
    const at = (file: string): EntryFinding =>
      finding('same', { location: { file, line: 1, column: 1 } });
    const entries = {
      '.': cell([at('a.js')]),
      './b': cell([at('b.js')]),
      './c': cell([at('b.js')]),
    };
    const text = textOf(entries);
    expect(text).toContain('  ., ./b, ./c on workerd: 2 errors, 0 warnings\n');
    expect(text).toContain('    unsupported  same  is not there\n      in 2 places\n');
    const verbose = textOf(entries, true);
    expect(verbose).toContain('on workerd: 2 errors, 0 warnings\n');
    expect(verbose.match(/unsupported {2}same/gu)).toHaveLength(2);
    expect(verbose).not.toContain('places');
  });

  it('prints a reason that several subpaths share once', () => {
    const unchecked: EntryStatus = {
      status: 'unchecked',
      errors: 0,
      warnings: 0,
      message: 'needs "react"',
    };
    const text = textOf({ './a': unchecked, './b': unchecked });
    expect(text).toContain('  ./a, ./b on workerd: not checked: needs "react"\n');
  });
});

describe('a package whose subpaths share their causes', { timeout: packageFlowTimeout }, () => {
  it('prints each cause once, without the entry file of edgefit', async () => {
    const result = await checkPackage(fixture('packages/shared-native'), {
      targets: ['workerd'],
    });
    const text = formatPackageText(result, { color: false, verbose: true });
    expect(text).toContain('., ./a, ./b on workerd: 2 errors, 0 warnings');
    expect(text.match(/native addon edgefit-fixture-shared-native/gu)).toHaveLength(1);
    expect(text.match(/unsupported {2}node:fs\.watch/gu)).toHaveLength(1);
    expect(text).toContain('/shared.js:');
    expect(text).not.toContain('.edgefit');
    expect(JSON.stringify(result.entries)).not.toContain('.edgefit');
  }, 30_000);
});
