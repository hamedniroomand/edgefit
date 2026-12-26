import { describe, expect, it } from 'vite-plus/test';

import { check } from '@/core/check.ts';
import type { TargetReport } from '@/core/check.ts';
import type { EdgefitConfig, TargetKey } from '@/types.ts';
import { edgefitError } from '~/helpers.ts';

import { project, worker, zed } from './deno-project.ts';

const map = JSON.stringify({ imports: { schema: 'npm:zed@1', '@/': './src/' } });
const applied = 'The imports of deno.json were applied.';

async function reportOf(
  root: string,
  target: TargetKey,
  config: EdgefitConfig = {},
): Promise<TargetReport> {
  const result = await check({
    root,
    config: { entry: 'src/index.ts', targets: [target], ...config },
  });
  const [report] = result.reports;
  if (report === undefined) {
    throw new Error('expected a report');
  }
  return report;
}

async function errorOf(root: string, config: EdgefitConfig = {}): ReturnType<typeof edgefitError> {
  const error = await edgefitError(reportOf(root, 'workerd', config));
  return error;
}

function notesAbout(report: TargetReport, text: string): string[] {
  return report.target.notes.filter(note => note.includes(text));
}

const mapped = project({
  ...zed,
  'deno.json': map,
  'src/a.ts': 'export const a = 1;\n',
  'src/index.ts': worker(
    "import 'schema';",
    "import '@/a.ts';",
    "import 'npm:zed@^1';",
    "import { join } from 'jsr:@std/path@1';",
    'join("a");',
  ),
});

describe('the imports of deno.json on other targets', () => {
  it.each(['workerd', 'bun'] as const)('checks them on %s, with a note', async target => {
    const report = await reportOf(mapped, target);

    expect(report.modules).toBe(3);
    expect(report.findings.map(finding => [finding.category, finding.api])).toEqual([
      ['unknown', 'jsr:@std/path@1'],
    ]);
    expect(notesAbout(report, applied)).toHaveLength(1);
  });

  it('has a note of its own when only the code names npm:', async () => {
    const root = project({
      ...zed,
      'deno.json': '{}',
      'src/index.ts': worker("import 'npm:zed';"),
    });

    const report = await reportOf(root, 'workerd');

    expect(notesAbout(report, applied)).toEqual([]);
    expect(notesAbout(report, 'npm: and jsr: imports')).toHaveLength(1);
  });

  it('is turned off by deno.configFile false', async () => {
    const error = await errorOf(mapped, { deno: { configFile: false } });

    expect(error.message).toContain('Could not resolve "schema"');
  });

  it('keeps what tsconfig.json paths and node_modules resolve', async () => {
    const root = project({
      ...zed,
      'tsconfig.json': JSON.stringify({ compilerOptions: { paths: { '@/*': ['./src/*'] } } }),
      'deno.json': JSON.stringify({ imports: { '@/': './other/', zed: './other/a.ts' } }),
      'src/a.ts': 'export const a = 1;\n',
      'other/a.ts': 'import fs from "node:fs";\nfs.watch("x");\n',
      'src/index.ts': worker("import '@/a.ts';", "import 'zed';"),
    });

    const report = await reportOf(root, 'workerd');

    expect(report.findings).toEqual([]);
    expect(notesAbout(report, 'deno.json')).toEqual([]);
  });
});

describe('a module that is not read', () => {
  // A Worker does not load a module from a URL, so that one is an error there.
  it.each([
    ['workerd', 'unsupported'],
    ['deno', 'unknown'],
  ] as const)(
    'is reported on %s where the code imports it, the URL as %s',
    async (key, category) => {
      const imports = { 'std/': 'https://deno.land/std@0.224.0/', p: 'jsr:@std/path@1' };
      const root = project({
        'deno.json': JSON.stringify({ imports }),
        'src/index.ts': worker(
          "import { join } from 'std/path/mod.ts';",
          "import * as p from 'p';",
          'join(p);',
        ),
      });

      const { findings } = await reportOf(root, key);

      const found = findings.map(
        finding =>
          `${finding.category} ${finding.api} ${finding.location.line}:${finding.location.column}`,
      );
      const expected = [
        `${category} https://deno.land/std@0.224.0/path/mod.ts 1:23`,
        'unknown jsr:@std/path@1 2:21',
      ];
      expect(found.toSorted()).toEqual(expected.toSorted());
    },
  );
});

describe('a deno.json that does not help', () => {
  it('names a package that is not installed, and what to run', async () => {
    const root = project({
      'deno.json': map,
      'src/index.ts': worker("import 'schema';", "import 'npm:other@2/sub';"),
    });

    const error = await errorOf(root);

    expect(error.hint).toBe(
      '"schema" (npm:zed@1 in deno.json) is not in node_modules. Set "nodeModulesDir": "auto" in deno.json and run `deno install`.\n' +
        '"npm:other@2/sub" is not in node_modules. Set "nodeModulesDir": "auto" in deno.json and run `deno install --entrypoint <entry>`.',
    );
  });

  it('does not stop a check when it names a missing import map', async () => {
    const root = project({
      'deno.json': '{ "importMap": "missing.json" }',
      'src/index.ts': worker(),
    });

    const report = await reportOf(root, 'workerd');

    expect(report.findings).toEqual([]);
    expect((await edgefitError(reportOf(root, 'deno'))).message).toContain('missing.json');
  });

  it('says why in the hint when an import then fails', async () => {
    const root = project({
      'deno.json': '{ "importMap": "missing.json" }',
      'src/index.ts': worker("import 'schema';"),
    });

    const error = await errorOf(root);

    expect(error.hint).toContain('deno.json could not be read, so its imports were not applied');
  });
});
