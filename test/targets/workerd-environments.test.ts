import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

import { check } from '@/core/check.ts';
import type { TargetReport } from '@/core/check.ts';
import type { WorkerdOptions } from '@/types.ts';

const main = 'src/index.ts';
const usesFs = "import fs from 'node:fs'; export default { fetch: () => fs.readFileSync('x') };";
const top = { main, compatibility_date: '2026-04-24', compatibility_flags: ['nodejs_compat'] };
const old = { compatibility_date: '2024-01-01', compatibility_flags: [] };

function project(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-env-'));
  for (const [file, text] of Object.entries({ [main]: usesFs, ...files })) {
    mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  return root;
}

const json = (config: object, files: Record<string, string> = {}): string =>
  project({ 'wrangler.json': JSON.stringify({ ...top, ...config }), ...files });

async function report(root: string, workerd: WorkerdOptions = {}): Promise<TargetReport> {
  const result = await check({ root, config: { workerd } });
  const [first] = result.reports;
  if (first === undefined) {
    throw new Error('No target was checked.');
  }
  return first;
}

const apis = ({ findings }: TargetReport): string[] => findings.map(finding => finding.api);
const environmentNotes = ({ target }: TargetReport): string[] =>
  target.notes.filter(note => note.includes('--env') || note.includes('environment'));

const note = (names: string): string =>
  `wrangler.json sets other values for ${names}. Pass --env ${names} to check them.`;

describe('a wrangler environment', () => {
  it.each(['wrangler.json', 'wrangler.jsonc'])('is checked when named, in %s', async file => {
    const root = project({ [file]: JSON.stringify({ ...top, env: { production: old } }) });
    const named = await report(root, { environment: 'production' });
    expect(apis(named)).toContain('node:fs.readFileSync');
    expect(named.target.settings).toContain(
      `compatibility_date 2024-01-01, flags: none (from ${file}, env production)`,
    );
    const unnamed = await report(root);
    expect(unnamed.findings).toEqual([]);
    expect(unnamed.target.notes).toContain(
      `${file} sets other values for production. Pass --env production to check them.`,
    );
  });

  it('is read from a TOML table', async () => {
    const toml = [
      `main = "${main}"`,
      'compatibility_date = "2026-04-24"',
      'compatibility_flags = ["nodejs_compat"]',
      '[env.production]',
      'compatibility_date = "2024-01-01"',
      'compatibility_flags = []',
    ].join('\n');
    const root = project({ 'wrangler.toml': toml });
    expect(apis(await report(root, { environment: 'production' }))).toContain(
      'node:fs.readFileSync',
    );
    expect((await report(root)).target.notes).toContain(
      'wrangler.toml sets other values for production. Pass --env production to check them.',
    );
  });
});

describe('what a wrangler environment sets', () => {
  it('takes what it does not set from the top level', async () => {
    const root = json({ env: { production: { compatibility_date: '2025-10-01' } } });
    const found = await report(root, { environment: 'production' });
    expect(found.target.settings).toContain('2025-10-01, flags: nodejs_compat (');
    expect(found.findings).toEqual([]);
  });

  it('replaces the flags of the top level with an empty list', async () => {
    const root = json({ env: { production: { compatibility_flags: [] } } });
    const found = await report(root, { environment: 'production' });
    expect(apis(found)).toContain('node:fs.readFileSync');
    expect((await report(root)).target.notes).toContain(note('production'));
  });

  it('uses its own main', async () => {
    const root = json(
      { env: { production: { main: 'src/other.ts' } } },
      { 'src/other.ts': 'export default {};' },
    );
    const found = await report(root, { environment: 'production' });
    expect(found.target.settings).toContain('entries from wrangler.json "env.production.main"');
    expect(found.findings).toEqual([]);
    expect((await report(root)).target.notes).toContain(note('production'));
  });
});

describe('the note about other environments', () => {
  it('gives no note when only bindings and vars change', async () => {
    const env = {
      production: { vars: { A: '1' }, kv_namespaces: [{ binding: 'B', id: 'b' }] },
      staging: { main: `./${main}`, compatibility_flags: ['nodejs_compat'] },
    };
    expect(environmentNotes(await report(json({ env })))).toEqual([]);
  });

  it('names each environment that differs once', async () => {
    const env = { production: old, staging: { ...old, main: 'src/x.ts' }, preview: {} };
    expect(environmentNotes(await report(json({ env })))).toEqual([
      'wrangler.json sets other values for production, staging. Pass --env <name> to check one of them.',
    ]);
  });

  it('gives no note for a value the edgefit config sets for every environment', async () => {
    const root = json({ env: { production: old } });
    const fixed = { compatibilityDate: '2026-04-24', compatibilityFlags: ['nodejs_compat'] };
    expect(environmentNotes(await report(root, fixed))).toEqual([]);
    const named = await report(root, { ...fixed, environment: 'production' });
    expect(named.target.settings).toContain('(from the edgefit config, env production)');
    expect(named.findings).toEqual([]);
  });

  it('is the top level for an empty name', async () => {
    const found = await report(json({ env: { production: old } }), { environment: '' });
    expect(found.target.settings).toContain('(from wrangler.json)');
    expect(found.target.notes).toContain(note('production'));
  });
});

describe('define, alias and no_bundle of an environment', () => {
  const guarded =
    "import fs from 'node:fs'; export default { fetch: () => { if (DEV) fs.watch('x'); } };";
  const define = { DEV: 'false' };

  it('does not take `define` from the top level', async () => {
    const root = json({ define, env: { production: {} } }, { [main]: guarded });
    expect((await report(root)).findings).toEqual([]);
    expect((await report(root)).target.notes).toContain(note('production'));
    const named = await report(root, { environment: 'production' });
    expect(apis(named)).toContain('node:fs.watch');
    expect(named.target.settings).not.toContain('define');
  });

  it('uses the `define` of the environment', async () => {
    const root = json({ env: { production: { define } } }, { [main]: guarded });
    const named = await report(root, { environment: 'production' });
    expect(named.findings).toEqual([]);
    expect(named.target.settings).toContain(', define from wrangler.json');
  });

  it('names the field of a `define` it cannot read', async () => {
    const root = json({ env: { production: { define: { DEV: false } } } });
    await expect(report(root, { environment: 'production' })).rejects.toThrow(
      'wrangler.json: "env.production.define.DEV" should be a string but got false.',
    );
  });

  it('reads `alias` at the top level only', async () => {
    const root = json(
      { alias: { lib: './src/top.ts' }, env: { production: { alias: { lib: './src/env.ts' } } } },
      {
        [main]: "import 'lib';",
        'src/top.ts': "import fs from 'node:fs'; fs.watch('x');",
        'src/env.ts': '',
      },
    );
    expect(apis(await report(root, { environment: 'production' }))).toContain('node:fs.watch');
    expect(environmentNotes(await report(root))).toEqual([]);
  });

  it('notes an environment that turns bundling off', async () => {
    const root = json({ env: { production: { no_bundle: true } } });
    expect((await report(root)).target.notes).toContain(note('production'));
  });
});

describe('an environment the config does not have', () => {
  it('stops and lists the names', async () => {
    const root = json({ env: { production: {}, staging: {} } });
    await expect(report(root, { environment: 'prod' })).rejects.toThrow(
      'wrangler.json has no environment "prod". It has: production, staging.',
    );
    await expect(report(root, { environment: 'toString' })).rejects.toThrow('has no environment');
  });

  it('stops when the config has no `env`, where wrangler only warns', async () => {
    await expect(report(json({}), { environment: 'production' })).rejects.toThrow(
      'wrangler.json has no environment "production". It has: none.',
    );
  });

  it('needs a wrangler config', async () => {
    const root = json({ env: { production: {} } });
    await expect(
      report(root, { environment: 'production', wranglerConfig: false }),
    ).rejects.toThrow('needs a wrangler config');
  });
});

describe('the environments of a Pages project', () => {
  const pages = (env: object): string =>
    project({
      'wrangler.json': JSON.stringify({
        ...top,
        main: undefined,
        pages_build_output_dir: 'dist',
        env,
      }),
      'functions/index.ts': usesFs,
    });

  it('applies production', async () => {
    const found = await report(pages({ production: old }), { environment: 'production' });
    expect(apis(found)).toContain('node:fs.readFileSync');
  });

  it('takes the top level for preview when only production is set', async () => {
    const found = await report(pages({ production: old }), { environment: 'preview' });
    expect(found.findings).toEqual([]);
    expect(found.target.notes).toContain(
      'wrangler.json has no env.preview, so Pages uses the top level for it.',
    );
  });

  it('has no other names', async () => {
    const root = pages({ staging: old });
    await expect(report(root, { environment: 'staging' })).rejects.toThrow(
      'only the environments preview and production',
    );
    expect(environmentNotes(await report(root))).toEqual([]);
  });
});

describe('the config that a build wrote', () => {
  const built = (config: object): string =>
    json(
      { env: { production: old } },
      {
        '.wrangler/deploy/config.json': JSON.stringify({ configPath: '../../dist/wrangler.json' }),
        'dist/wrangler.json': JSON.stringify({ ...top, main: `../${main}`, ...config }),
      },
    );

  const staging = { targetEnvironment: 'staging' };

  it.each([{}, { wranglerConfig: 'dist/wrangler.json' }])('refuses another name', async options => {
    const root = built(staging);
    await expect(report(root, { ...options, environment: 'production' })).rejects.toThrow(
      'dist/wrangler.json was built for the environment "staging", not "production".',
    );
  });

  it('is checked as it is when it names no environment, as wrangler does', async () => {
    const found = await report(built({}), { environment: 'production' });
    expect(found.target.settings).toContain('(from dist/wrangler.json)');
    expect(found.target.notes).toContain(
      'dist/wrangler.json was written by a build that does not say its environment, so --env production changes nothing.',
    );
  });

  it('says for which environment it was built', async () => {
    const found = await report(built(staging));
    expect(found.target.settings).toContain('(from dist/wrangler.json, built for env staging)');
  });

  it('is not refused for a Pages project', async () => {
    const root = built({ ...staging, main: undefined, pages_build_output_dir: 'out' });
    const result = await check({
      root,
      config: { entry: main, workerd: { environment: 'production' } },
    });
    expect(result.reports[0]?.target.settings).toContain('env production');
  });

  it('takes the environment it was built for', async () => {
    const found = await report(built({ targetEnvironment: 'production' }), {
      environment: 'production',
    });
    expect(found.target.settings).toContain('(from dist/wrangler.json, env production)');
  });
});
