import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

import { check } from '@/core/check.ts';
import type { TargetReport } from '@/core/check.ts';
import type { EdgefitConfig, TargetKey } from '@/types.ts';

const targets: TargetKey[] = ['workerd', 'bun', 'deno', 'netlify-edge', 'vercel-edge'];
const others = ['bun', 'deno', 'netlify-edge', 'vercel-edge'];

async function reports(
  source: string,
  files: Record<string, string> = {},
  config: EdgefitConfig = {},
  built?: string,
): Promise<TargetReport[]> {
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-runtime-modules-'));
  const all = { 'package.json': '{ "type": "module" }', 'src/index.ts': source, ...files };
  for (const [name, text] of Object.entries(all)) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), text);
  }
  const result = await check({
    root,
    config: { targets, entry: 'src/index.ts', ...config },
    built,
  });
  return result.reports;
}

/** The targets with a finding, and the APIs of their findings. */
function failing(found: readonly TargetReport[]): Record<string, string[]> {
  return Object.fromEntries(
    found
      .filter(report => report.findings.length > 0)
      .map(report => [report.target.key, report.findings.map(finding => finding.api).toSorted()]),
  );
}

const on = (keys: readonly string[], ...apis: string[]): Record<string, string[]> =>
  Object.fromEntries(keys.map(key => [key, apis]));

describe('a module that only one runtime has', () => {
  it.each([
    ['bun:sqlite', ['workerd', 'deno', 'netlify-edge', 'vercel-edge']],
    ['bun', ['workerd', 'deno', 'netlify-edge', 'vercel-edge']],
    ['cloudflare:sockets', others],
  ])('gives one error for %s on each target that lacks it', async (specifier, lacking) => {
    const found = await reports(`import * as m from '${specifier}';\nexport default m;\n`);
    expect(failing(found)).toEqual(on(lacking, specifier));
  });

  it('says that the build fails only where the bundler was seen to fail', async () => {
    const found = await reports("import 'bun:sqlite';\n");
    expect(found.map(report => report.findings[0]?.detail)).toEqual([
      'is a Bun module, which Cloudflare Workers does not have, so the build fails',
      undefined,
      'is a Bun module, which Deno does not have',
      'is a Bun module, which Netlify Edge Functions does not have',
      'is a Bun module, which Vercel Edge does not have',
    ]);
  });
});

describe('the loads of a module that only one runtime has', () => {
  it('reads every way to load it', async () => {
    const found = await reports(
      [
        "import 'bun:a';",
        "export { x } from 'bun:b';",
        "export * from 'bun:c';",
        "const name = 'bun:d';",
        "export default [require('bun:e'), require(name), await import('bun:f')];",
      ].join('\n'),
      {},
      { targets: ['deno'] },
    );
    expect(failing(found)).toEqual(
      on(['deno'], 'bun:a', 'bun:b', 'bun:c', 'bun:d', 'bun:e', 'bun:f'),
    );
  });

  it('gives nothing for an import that is only used as a type', async () => {
    const found = await reports(
      [
        "import type { Database } from 'bun:sqlite';",
        "import { Statement } from 'bun:sqlite';",
        "import { type Other } from 'bun:ffi';",
        "export type { Changes } from 'bun:sqlite';",
        'export default (db: Database, statement: Statement, other: Other) => db;',
      ].join('\n'),
    );
    expect(failing(found)).toEqual({});
  });
});

describe('the guards of a module that only one runtime has', () => {
  it.each([
    "if (typeof Bun !== 'undefined') await import('bun:sqlite');",
    "if (process.versions.bun) require('bun:sqlite');",
  ])('fails only the build behind a runtime check: %s', async source => {
    expect(failing(await reports(source))).toEqual(on(['workerd'], 'bun:sqlite'));
  });

  it('is guarded by a runtime check when wrangler does not bundle', async () => {
    const source = "if (typeof Bun !== 'undefined') await import('bun:sqlite');";
    const wrangler = { 'wrangler.json': '{ "no_bundle": true }' };
    expect(failing(await reports(source, wrangler))).toEqual({});
    expect(failing(await reports("import 'bun:sqlite';", wrangler)).workerd).toEqual([
      'bun:sqlite',
    ]);
  });

  it('is guarded by a runtime check in build output, which may be deployed as it is', async () => {
    const output = {
      'dist/index.js': "if (typeof Bun !== 'undefined') await import('bun:sqlite');",
    };
    expect(failing(await reports('', output, {}, 'dist'))).toEqual({});
  });

  it.each([
    "try { await import('bun:sqlite'); } catch {}",
    "try { require('bun:sqlite'); } catch {}",
    "await import('bun:sqlite').catch(() => {});",
    "await import('bun:sqlite').then(m => m).catch(() => {});",
    "import('bun:sqlite').then(m => m, () => {});",
  ])('is guarded where the error is handled: %s', async source => {
    expect(failing(await reports(source))).toEqual({});
  });

  it('fails in a function inside a try, which the try does not cover', async () => {
    const found = await reports(
      "let load; try { load = () => require('bun:sqlite'); } catch {}\nexport default load;\n",
    );
    expect(Object.keys(failing(found))).toEqual(['workerd', 'deno', 'netlify-edge', 'vercel-edge']);
  });
});

describe('the names of a module that only one runtime has', () => {
  it('resolves a package named bun on a target without the module', async () => {
    const found = await reports("import { x } from 'bun';\nexport default x;\n", {
      'node_modules/bun/package.json': '{ "name": "bun", "version": "1.0.0", "main": "index.js" }',
      'node_modules/bun/index.js': 'exports.x = 1;',
    });
    expect(failing(found)).toEqual({});
  });

  it('gives nothing for a module that the browser field leaves empty', async () => {
    const found = await reports(
      "import { x } from 'pkg';\nexport default x;\n",
      {
        'node_modules/pkg/package.json':
          '{ "name": "pkg", "version": "1.0.0", "main": "index.js", "browser": { "bun:sqlite": false } }',
        'node_modules/pkg/index.js': "exports.x = require('bun:sqlite');",
      },
      { targets: ['workerd'] },
    );
    expect(failing(found)).toEqual({});
  });

  it('can be ignored by its name', async () => {
    const found = await reports("import 'bun:sqlite';\n", {}, { ignore: [{ api: 'bun:sqlite' }] });
    expect(failing(found)).toEqual({});
  });
});
