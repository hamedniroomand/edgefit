import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

import { check } from '@/core/check.ts';
import type { CheckResult, TargetReport } from '@/core/check.ts';
import type { EdgefitConfig } from '@/types.ts';

const base = { compatibility_date: '2026-04-24', compatibility_flags: ['nodejs_compat'] };
const main = 'src/index.ts';
const watch = "import fs from 'node:fs'; export default () => fs.watch('x');";

function project(files: Record<string, string>, wrangler: object): string {
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-bundler-'));
  const all = { 'wrangler.json': JSON.stringify({ ...base, main, ...wrangler }), ...files };
  for (const [file, text] of Object.entries(all)) {
    mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  return root;
}

async function report(root: string, config: EdgefitConfig = {}): Promise<TargetReport> {
  const result: CheckResult = await check({ root, config });
  const [first] = result.reports;
  if (first === undefined) {
    throw new Error('No target was checked.');
  }
  return first;
}

const apis = ({ findings }: TargetReport): string[] => findings.map(finding => finding.api);

const badLib = {
  'node_modules/bad-lib/index.js': watch,
  'src/shim.ts': 'export default () => 1;',
  [main]: "import run from 'bad-lib'; export default { fetch: () => run() };",
};

describe('alias of the wrangler config', () => {
  it('checks the module that replaces a package', async () => {
    const found = await report(project(badLib, { alias: { 'bad-lib': './src/shim.ts' } }));
    expect(found.findings).toEqual([]);
    expect(found.modules).toBe(2);
    expect(found.target.settings).toContain(', alias from wrangler.json');
  });

  it('resolves an alias of a package that is not installed', async () => {
    const { 'node_modules/bad-lib/index.js': _left, ...files } = badLib;
    const found = await report(project(files, { alias: { 'bad-lib': './src/shim.ts' } }));
    expect(found.findings).toEqual([]);
  });

  it('names the alias in the chain', async () => {
    const files = { ...badLib, 'src/shim.ts': watch };
    const found = await report(project(files, { alias: { 'bad-lib': './src/shim.ts' } }));
    expect(found.findings[0]?.chain).toEqual([main, 'bad-lib (alias src/shim.ts)']);
    // An empty alias replaces nothing.
    const left = await report(project(files, { alias: { 'bad-lib': '' } }));
    expect(left.findings[0]?.chain).toEqual([main, 'bad-lib']);
  });

  it('replaces a Node.js module only by the specifier of the key', async () => {
    const files = {
      'src/shim.ts': 'export default { watch: () => 1 };',
      [main]: "import a from 'fs'; import b from 'node:fs'; a.watch('a'); b.watch('b');",
    };
    const found = await report(project(files, { alias: { fs: './src/shim.ts' } }));
    expect(found.findings.map(item => [item.api, item.location.line])).toEqual([
      ['node:fs.watch', 1],
    ]);
    expect(found.findings[0]?.otherLocations).toEqual([]);
  });
});

describe('the imports that an alias replaces', () => {
  it('applies to require() and to the imports of a package, not to a longer specifier', async () => {
    const files = {
      'src/shim.ts': 'export default 1;',
      'node_modules/lib/sub.js': watch,
      'node_modules/dep/index.js': "require('lib'); export default 1;",
      [main]: "import 'dep'; import run from 'lib/sub'; run();",
    };
    const found = await report(project(files, { alias: { lib: './src/shim.ts' } }));
    expect(apis(found)).toEqual(['node:fs.watch']);
    expect(found.findings[0]?.package?.name).toBe('lib');
  });

  it('gives a package name the file that require() loads', async () => {
    const files = {
      'node_modules/real/package.json': JSON.stringify({
        name: 'real',
        exports: { workerd: './worker.js', require: './node.js' },
      }),
      'node_modules/real/worker.js': 'export default 1;',
      'node_modules/real/node.js': "require('node:fs').watch('x');",
      [main]: "import 'fake';",
    };
    const found = await report(project(files, { alias: { fake: 'real' } }));
    expect(found.findings[0]?.chain).toEqual([main, 'fake (alias real)']);
  });
});

describe('where the alias of the wrangler config applies', () => {
  it('starts a relative path at the folder of the config', async () => {
    const root = project(
      { ...badLib, 'conf/shim.ts': 'export default () => 1;', 'src/shim.ts': watch },
      {},
    );
    const conf = { ...base, main: '../src/index.ts', alias: { 'bad-lib': './shim.ts' } };
    writeFileSync(path.join(root, 'conf/wrangler.json'), JSON.stringify(conf));
    const found = await report(root, { workerd: { wranglerConfig: 'conf/wrangler.json' } });
    expect(found.findings).toEqual([]);
  });

  it.each([
    ['nothing-here', 'which cannot be resolved'],
    ['./src/shim', 'which cannot be resolved'],
    ['node:path', 'a Node.js module'],
  ])('names an alias to %s that fails the build', async (target, message) => {
    await expect(
      check({ root: project(badLib, { alias: { 'bad-lib': target } }) }),
    ).rejects.toThrow(
      new RegExp(
        `The alias "bad-lib" of the wrangler config points to "${target}", ${message}`,
        'u',
      ),
    );
  });
});

describe('who uses the alias of the wrangler config', () => {
  it('is not used by another target', async () => {
    const root = project(badLib, { alias: { 'bad-lib': './src/shim.ts' } });
    const config: EdgefitConfig = { entry: main, targets: ['workerd', 'vercel-edge'] };
    const result = await check({ root, config });
    const [workerd, vercel] = result.reports as [TargetReport, TargetReport];
    expect(workerd.findings).toEqual([]);
    expect(apis(vercel)).not.toEqual([]);
    expect(vercel.target.settings).not.toContain('alias');
  });

  it.each([{ no_bundle: true }, { pages_build_output_dir: 'dist' }])(
    'is not used where wrangler does not use it: %o',
    async extra => {
      const root = project(badLib, { alias: { 'bad-lib': './src/shim.ts' }, ...extra });
      const found = await report(root, { entry: main });
      expect(apis(found)).toEqual(['node:fs.watch']);
    },
  );

  it('starts at the root with the config of a build', async () => {
    const built = { ...base, main: 'index.js', alias: { 'bad-lib': './src/shim.ts' } };
    const root = project(
      {
        ...badLib,
        '.wrangler/deploy/config.json': '{"configPath":"../../dist/wrangler.json"}',
        'dist/wrangler.json': JSON.stringify(built),
        'dist/index.js': "import run from 'bad-lib'; export default { fetch: () => run() };",
      },
      {},
    );
    expect((await report(root)).findings).toEqual([]);
  });
});

const branch = {
  [main]: "import fs from 'node:fs';\nif (IS_NODE) { fs.watch('x') }\nexport default {};",
};

describe('define of the wrangler config', () => {
  it('removes a branch that the build removes', async () => {
    const found = await report(project(branch, { define: { IS_NODE: 'false' } }));
    expect(found.findings).toEqual([]);
    expect(found.target.settings).toContain(', define from wrangler.json');
  });

  it('keeps a branch that runs', async () => {
    const found = await report(project(branch, { define: { IS_NODE: 'true' } }));
    expect(apis(found)).toEqual(['node:fs.watch']);
  });

  it('does not follow an import in a removed branch', async () => {
    const files = { [main]: "if (IS_NODE) { require('not-installed') }\nexport default {};" };
    const found = await report(project(files, { define: { IS_NODE: 'false' } }));
    expect(found.modules).toBe(1);
  });

  it('is not used by another target', async () => {
    const root = project(branch, { define: { IS_NODE: 'false' } });
    const config: EdgefitConfig = { entry: main, targets: ['workerd', 'vercel-edge'] };
    const result = await check({ root, config });
    expect(result.reports[0]?.findings).toEqual([]);
    expect(result.reports[1]?.findings).not.toEqual([]);
  });
});

describe('the values of a define', () => {
  it('sets NODE_ENV, and env.NODE_ENV of the edgefit config wins', async () => {
    const files = {
      [main]:
        "import fs from 'node:fs';\nif (process.env.NODE_ENV === 'development') fs.watch('x');",
    };
    const root = project(files, { define: { 'process.env.NODE_ENV': '"development"' } });
    const own = await report(root);
    expect(apis(own)).toEqual(['node:fs.watch']);
    expect(own.target.settings).toContain(
      'NODE_ENV development (from the define of wrangler.json)',
    );
    const set = await report(root, { env: { NODE_ENV: 'production' } });
    expect(set.findings).toEqual([]);
    expect(set.target.settings).toContain('NODE_ENV production (from the config)');
  });

  it.each([
    [{ alias: 'x' }, '"alias" should be an object but got "x"'],
    [{ alias: null }, '"alias" should be an object but got null'],
    [{ alias: { a: 1 } }, '"alias.a" should be a string but got 1'],
    [{ define: { A: true } }, '"define.A" should be a string but got true'],
    [{ define: { A: 'foo bar' } }, 'Invalid define value'],
    [{ no_bundle: true, define: { A: true } }, '"define.A" should be a string but got true'],
  ])('fails as wrangler does for %o', async (wrangler, message) => {
    await expect(check({ root: project(branch, wrangler) })).rejects.toThrow(message);
  });

  it('does not read a wrong value in a Pages project, as its build', async () => {
    const root = project(branch, { pages_build_output_dir: 'dist', define: { A: true } });
    expect((await report(root)).target.settings).not.toContain('define');
  });
});
