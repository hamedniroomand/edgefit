import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

import { run } from '@/cli/run.ts';
import type { EdgefitConfig, IgnoreRule } from '@/types.ts';
import { captureIo } from '~/helpers.ts';

/** `node:fs.watch` is unsupported on workerd and supported on bun. */
const source = `
import fs from 'node:fs';
export default () => {
  fs.watch('.');
  if (typeof Bun !== 'undefined') Bun.serve({});
};
`;

const wrangler = {
  main: 'src/index.ts',
  compatibility_date: '2026-04-24',
  compatibility_flags: ['nodejs_compat'],
  env: { production: { compatibility_date: '2026-04-24', compatibility_flags: ['nodejs_compat'] } },
};

const unused: IgnoreRule = { package: 'chokidar' };
const used: IgnoreRule = { api: 'node:fs.watch', reason: 'dev only' };
const note =
  "note: ignore rule { package: 'chokidar' } matches no finding. Remove it, or check its spelling.";

function project(config: EdgefitConfig): string {
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-ignore-'));
  const files = {
    'src/index.ts': source,
    'src/other.ts': source,
    'wrangler.json': JSON.stringify(wrangler),
    'edgefit.config.mjs': `export default ${JSON.stringify(config)};`,
  };
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  return root;
}

async function check(
  config: EdgefitConfig,
  argv: string[] = [],
): Promise<{ code: number; output: string }> {
  const io = captureIo(project(config));
  const code = await run(['check', '--no-color', ...argv], io);
  return { code, output: io.output() };
}

async function unusedIn(config: EdgefitConfig, argv: string[] = []): Promise<unknown> {
  const { output } = await check(config, ['--format', 'json', ...argv]);
  return (JSON.parse(output) as { unusedIgnoreRules?: unknown }).unusedIgnoreRules;
}

describe('an ignore rule that matches nothing', () => {
  it('gets a note and a JSON field, and leaves the exit code', async () => {
    const without = await check({});
    const { code, output } = await check({ ignore: [unused] });

    expect(code).toBe(without.code);
    expect(code).toBe(1);
    expect(output).toContain(note);
    expect((await check({ ignore: [used, unused] })).code).toBe(0);
    await expect(unusedIn({ ignore: [used, unused] })).resolves.toStrictEqual([unused]);
    await expect(unusedIn({ ignore: [used] })).resolves.toBeUndefined();
  });

  it('gets a notice in the github format', async () => {
    const { output } = await check({ ignore: [unused] }, ['--format', 'github']);

    expect(output).toContain('::notice title=edgefit%3A unused ignore rule::ignore rule');
  });

  it('is used when it matches on one of two targets', async () => {
    const config: EdgefitConfig = { targets: ['workerd', 'bun'], ignore: [used] };

    await expect(unusedIn(config)).resolves.toBeUndefined();
  });

  it.each<[string, EdgefitConfig]>([
    ['only guarded findings', { ignore: [{ api: 'Bun.*' }] }],
    ['only a category that is off', { levels: { unsupported: 'off' }, ignore: [used] }],
    ['the same finding as another rule', { ignore: [used, { api: 'node:fs.*' }] }],
    ['the same finding, in the other order', { ignore: [{ api: 'node:fs.*' }, used] }],
  ])('is used when it matches %s', async (_name, config) => {
    await expect(unusedIn(config)).resolves.toBeUndefined();
  });
});

describe('a run that cannot judge the ignore rules', () => {
  const two: EdgefitConfig = { targets: ['workerd', 'bun'], ignore: [unused] };
  const entry: EdgefitConfig = { entry: 'src/index.ts', ignore: [unused] };

  it.each<[string, EdgefitConfig, string[]]>([
    ['--target leaves out a configured target', two, ['--target', 'workerd']],
    ['--target leaves out the default target', { ignore: [unused] }, ['--target', 'bun']],
    ['--entry replaces what the targets find', { ignore: [unused] }, ['--entry', 'src/index.ts']],
    ['--entry leaves out a configured entry', entry, ['--entry', 'src/other.ts']],
    ['--env names another environment', { ignore: [unused] }, ['--env', 'production']],
    ['--built scans the output', { ignore: [unused] }, ['--built', 'src/index.ts']],
    ['a target is skipped', { targets: ['workerd', 'vercel-edge'], ignore: [unused] }, []],
  ])('gives no note when %s', async (_name, config, argv) => {
    const { output } = await check(config, argv);

    expect(output).toContain('  entry src/');
    expect(output).not.toContain('matches no finding');
  });

  it('gives no note for build output that it finds by itself, which has no package names', async () => {
    const root = project({ ignore: [unused] });
    const files = {
      '.wrangler/deploy/config.json': '{ "configPath": "../../dist/wrangler.json" }',
      'dist/wrangler.json': JSON.stringify({ ...wrangler, main: 'index.js', no_bundle: true }),
      'dist/index.js': source,
    };
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
      writeFileSync(path.join(root, file), text);
    }
    const io = captureIo(root);
    await run(['check', '--no-color'], io);

    expect(io.output()).toContain('entry dist/index.js');
    expect(io.output()).not.toContain('matches no finding');
  });

  it.each<[string, EdgefitConfig, string[]]>([
    ['--target names every configured target', two, ['--target', 'bun', '--target', 'workerd']],
    ['--entry names every configured entry', entry, ['--entry', './src/index.ts']],
  ])('gives the note when %s', async (_name, config, argv) => {
    const { output } = await check(config, argv);

    expect(output).toContain(note);
  });
});

describe('--verbose', () => {
  it('shows what each rule hides, with its reason', async () => {
    const { output } = await check({ ignore: [used, unused] }, ['--verbose']);

    expect(output).toContain("ignore rule { api: 'node:fs.watch' } hides 1 finding: dev only\n");
    expect(output).toContain(note);
    expect(output).not.toContain("{ package: 'chokidar' } hides");
  });

  it('counts a guarded finding as hidden', async () => {
    const { output } = await check({ ignore: [{ api: 'Bun.*' }] }, ['--verbose']);

    expect(output).toContain("ignore rule { api: 'Bun.*' } hides 1 finding\n");
  });
});
