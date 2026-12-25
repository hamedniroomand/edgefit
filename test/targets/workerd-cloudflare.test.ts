import { describe, expect, it } from 'vite-plus/test';

import { check } from '@/core/check.ts';
import { fixture } from '~/helpers.ts';

import {
  apis,
  entry,
  newSettings,
  objectConfig,
  oldSettings,
  project,
  report,
} from './cloudflare-project.ts';

const header = 'compatibility_date 2024-01-01, flags: none (from cloudflare.config.ts)';
const imports = "import { defineConfig, defineWorker } from 'cf/config';\n";
const imported = `import * as entrypoint from './${entry}' with { type: 'cf-worker' };\n`;
const worker = `{ entrypoint, ${oldSettings} }`;

const shapes: [string, string][] = [
  ['an object', objectConfig(oldSettings)],
  [
    'a path without an extension',
    `export default { worker: { entrypoint: './src/worker', ${oldSettings} } };`,
  ],
  ['a cf-worker import', `${imported}export default { worker: ${worker} };`],
  ['defineConfig', `${imports}${imported}export default defineConfig({ worker: ${worker} });`],
  [
    'a function',
    `${imports}${imported}export default defineConfig(() => ({ worker: ${worker} }));`,
  ],
  ['an async function', `${imported}export default async () => ({ worker: ${worker} });`],
  ['a promise', `${imported}export default Promise.resolve({ worker: ${worker} });`],
  [
    'defineWorker',
    `${imports}${imported}export default { worker: defineWorker(async () => (${worker})) };`,
  ],
];

describe('cloudflare.config.ts', () => {
  it.each(shapes)('gives the entry, the date and the flags as %s', async (_name, text) => {
    const result = await report(project({ 'cloudflare.config.ts': text }));
    expect(result.entries).toEqual([entry]);
    expect(result.target.settings).toContain(header);
    expect(result.target.settings).toContain(
      'entries from cloudflare.config.ts "worker.entrypoint"',
    );
    expect(apis(result)).toContain('node:fs.readFileSync');
  });

  it('reads an imported module of the config, and a cf-worker import in it', async () => {
    const root = project({
      'cloudflare.config.ts':
        "import { api } from './infra/api.ts'; export default { worker: api };",
      'infra/api.ts': `import * as entrypoint from '../${entry}' with { type: 'cf-worker' };\nexport const api = ${worker};`,
    });
    expect((await report(root)).entries).toEqual([entry]);
  });

  it('takes the date and the flags of a Worker with assets only', async () => {
    const root = project({
      'cloudflare.config.ts': `export default { worker: { ${oldSettings} } };`,
    });
    const result = await check({ root, config: { entry } });
    expect(result.reports[0]?.target.settings).toContain(header);
  });

  it('runs the config, and not the Worker', async () => {
    const root = project({
      'cloudflare.config.ts': `${imported}export default { worker: ${worker} };`,
      [entry]: "throw new Error('the Worker ran');",
    });
    await expect(report(root)).resolves.toBeDefined();
  });
});

const byMode = `export default ({ mode, isPreview }) => ({ worker: {
  entrypoint: '${entry}',
  compatibilityDate: isPreview ? 'preview' : '2026-04-24',
  compatibilityFlags: mode === undefined || mode === 'production' ? ['nodejs_compat', String(mode)] : [],
} });`;
const vitePlugin = JSON.stringify({ devDependencies: { '@cloudflare/vite-plugin': '2.2.3' } });
const flagsOf = (mode: string): string =>
  `flags: nodejs_compat, ${mode} (from cloudflare.config.ts)`;

describe('the mode of cloudflare.config.ts', () => {
  it('is none without an environment, as cf gives to wrangler', async () => {
    const result = await report(project({ 'cloudflare.config.ts': byMode }));
    expect(result.target.settings).toContain(flagsOf('undefined'));
    expect(result.target.settings).toContain('compatibility_date 2026-04-24');
  });

  it('is production for a project that Vite builds', async () => {
    const root = project({ 'cloudflare.config.ts': byMode, 'package.json': vitePlugin });
    expect((await report(root)).target.settings).toContain(flagsOf('production'));
    expect((await report(root, { environment: '' })).target.settings).toContain(
      flagsOf('production'),
    );
  });

  it('is the environment that is named', async () => {
    const root = project({ 'cloudflare.config.ts': byMode });
    const staging = await report(root, { environment: 'staging' });
    expect(staging.target.settings).toContain(
      'flags: none (from cloudflare.config.ts, mode staging)',
    );
    expect(apis(staging)).toContain('node:fs.readFileSync');
    expect(staging.target.notes.join()).not.toContain('does not read the mode');
  });

  it('has a note when the config does not read it', async () => {
    const root = project({ 'cloudflare.config.ts': objectConfig(newSettings) });
    expect((await report(root, { environment: 'staging' })).target.notes).toContain(
      'cloudflare.config.ts does not read the mode, so --env staging changes nothing.',
    );
  });
});

const wrangler = (fields: object): string =>
  JSON.stringify({ main: entry, compatibility_date: '2026-04-24', ...fields });
const usedNote =
  'wrangler.json has another compatibility_date or other flags than cloudflare.config.ts. ' +
  'cf reads only cloudflare.config.ts, so wrangler.json is not used. To check it, set `workerd.wranglerConfig`.';
const both = (fields: object, files: Record<string, string> = {}): string =>
  project({
    'cloudflare.config.ts': objectConfig(oldSettings),
    'wrangler.json': wrangler(fields),
    ...files,
  });

describe('cloudflare.config.ts next to a wrangler config', () => {
  it('wins, and a note says that the settings differ', async () => {
    const result = await report(both({ compatibility_flags: ['nodejs_compat'] }));
    expect(result.target.settings).toContain(header);
    expect(result.target.notes).toContain(usedNote);
  });

  it('has no note when the date and the flags are the same', async () => {
    const result = await report(both({ compatibility_date: '2024-01-01' }));
    expect(result.target.notes.join()).not.toContain('wrangler.json');
  });

  it('leaves out its alias, define and environments', async () => {
    const root = both({
      compatibility_date: '2024-01-01',
      alias: { 'node:fs': './nothing.ts' },
      define: { 'process.env.NODE_ENV': '"x"' },
      env: { staging: { compatibility_date: '2026-04-24' } },
    });
    const result = await report(root);
    expect(result.target.settings).not.toContain('alias');
    expect(result.target.notes.join()).not.toContain('--env');
    expect(apis(result)).toContain('node:fs.readFileSync');
    await expect(report(root, { environment: 'other' })).resolves.toBeDefined();
  });

  it('compares with the environment of the mode', async () => {
    const root = both({ env: { staging: { compatibility_date: '2024-01-01' } } });
    const staging = await report(root, { environment: 'staging' });
    expect(staging.target.notes.join()).not.toContain('wrangler.json');
  });

  it('wins over the config that a build wrote, which cf does not read', async () => {
    const root = both(
      {},
      {
        'built/wrangler.json': wrangler({ main: '../src/worker.ts' }),
        '.wrangler/deploy/config.json': '{ "configPath": "../../built/wrangler.json" }',
      },
    );
    const result = await report(root);
    expect(result.target.settings).toContain(header);
    expect(result.target.notes.join()).toContain('built/wrangler.json');
  });
});

describe('cloudflare.config.ts and the other settings', () => {
  it('does not stop at a wrangler config that cannot be read', async () => {
    const result = await report(both({}, { 'wrangler.json': '{' }));
    expect(result.target.settings).toContain(header);
    expect(result.target.notes.join()).not.toContain('wrangler.json');
  });

  it('loses to workerd.wranglerConfig', async () => {
    const root = both({ compatibility_flags: ['nodejs_compat'] });
    const named = await report(root, { wranglerConfig: 'wrangler.json' });
    expect(named.target.settings).toContain('(from wrangler.json)');
    expect(named.target.notes.join()).not.toContain('cloudflare.config.ts');
  });

  it('is not read with workerd.wranglerConfig false', async () => {
    const root = project({ 'cloudflare.config.ts': "throw new Error('ran');" });
    const result = await check({ root, config: { entry, workerd: { wranglerConfig: false } } });
    expect(result.reports[0]?.target.settings).toContain('compatibility data defaults');
  });

  it('says that wrangler.config.ts is not read, unless Vite builds', async () => {
    const files = {
      'cloudflare.config.ts': objectConfig(newSettings),
      'wrangler.config.ts': "export default { alias: { a: './b' } };",
    };
    const note =
      'wrangler.config.ts is not read, so its alias, define and noBundle are not applied.';
    expect((await report(project(files))).target.notes).toContain(note);
    const vite = project({ ...files, 'package.json': vitePlugin });
    expect((await report(vite)).target.notes).not.toContain(note);
  });
});

/** The real `cf build` accepts this app. Its `cf` is a stub, so the tests need no install. */
describe('a project of the cf CLI', () => {
  const root = fixture('cloudflare-app');

  it('is checked with the settings of a deploy', async () => {
    const result = await report(root);
    expect(result.entries).toEqual(['src/worker.ts']);
    expect(result.target.settings).toContain(
      'compatibility_date 2026-04-24, flags: nodejs_compat (from cloudflare.config.ts)',
    );
    expect(result.findings).toEqual([]);
  });

  it('is checked in the mode that is named', async () => {
    const result = await report(root, { environment: 'legacy' });
    expect(apis(result)).toContain('node:fs.readFileSync');
  });

  it('names the keys of cloudflare.config.ts in the fixes and the notes', async () => {
    const { target, findings } = await report(root, { environment: 'legacy' });
    expect(findings[0]?.suggestion).toMatchObject({
      text: 'Add `nodejs_compat` to `compatibilityFlags`.',
      setting: { name: 'compatibilityFlags', value: 'nodejs_compat' },
    });
    expect(target.notes.join()).toContain(
      'Add it to compatibilityFlags or use a compatibilityDate',
    );
  });
});
