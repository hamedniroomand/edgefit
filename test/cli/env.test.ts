import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

import { run } from '@/cli/run.ts';
import { captureIo } from '~/helpers.ts';
import type { CapturedIo } from '~/helpers.ts';

const top = {
  main: 'src/index.ts',
  compatibility_date: '2026-04-24',
  compatibility_flags: ['nodejs_compat'],
};

/** A project whose production environment has no flags, with `environment` in the edgefit config. */
function project(environment?: string): string {
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-env-cli-'));
  const env = { production: { compatibility_date: '2024-01-01', compatibility_flags: [] }, b: {} };
  const files: Record<string, string> = {
    'src/index.ts': "import fs from 'node:fs'; export default () => fs.readFileSync('x');",
    'wrangler.json': JSON.stringify({ ...top, env }),
    ...(environment === undefined
      ? {}
      : { 'edgefit.config.mjs': `export default { workerd: { environment: '${environment}' } };` }),
  };
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  return root;
}

async function edgefit(argv: string[], root = project()): Promise<CapturedIo & { code: number }> {
  const io = captureIo(root);
  const code = await run(argv, io);
  return { ...io, code };
}

describe('--env', () => {
  it('is checked and shown in the header and the JSON report', async () => {
    expect((await edgefit(['check'])).code).toBe(0);
    const text = await edgefit(['check', '--env', 'production']);
    expect(text.code).toBe(1);
    expect(text.output()).toContain('(from wrangler.json, env production)');
    const json = await edgefit(['check', '--env', 'production', '--format', 'json']);
    const report = JSON.parse(json.output()) as {
      version: number;
      targets: { settings: string }[];
    };
    expect(report.version).toBe(2);
    expect(report.targets[0]?.settings).toContain('env production');
  });

  it('works for compare', async () => {
    const { code, output } = await edgefit(['compare', 'workerd', 'bun', '--env', 'production']);
    expect(code).toBe(1);
    expect(output()).toContain('node:fs.readFileSync');
  });

  it('exits with 2 for an unknown name and lists the names', async () => {
    const { code, errors } = await edgefit(['check', '--env', 'prod']);
    expect(code).toBe(2);
    expect(errors()).toContain('wrangler.json has no environment "prod". It has: production, b.');
  });

  it.each([
    ['check', '--target', 'bun'],
    ['compare', 'bun', 'deno'],
  ])('exits with 2 when workerd is not checked: %s', async (...argv) => {
    const { code, errors } = await edgefit([...argv, '--env', 'production']);
    expect(code).toBe(2);
    expect(errors()).toContain('this run does not check workerd');
  });

  it('wins over `workerd.environment` of the config', async () => {
    const root = project('production');
    expect((await edgefit(['check'], root)).code).toBe(1);
    expect((await edgefit(['check', '--env', 'b'], root)).code).toBe(0);
    expect((await edgefit(['check', '--env='], root)).code).toBe(0);
    expect((await edgefit(['check', '--target', 'bun'], root)).code).toBe(0);
  });

  it('is not an option of `package`', async () => {
    const { code, errors } = await edgefit(['package', '.', '--env', 'production']);
    expect(code).toBe(2);
    expect(errors()).toContain("Unknown option '--env'");
  });
});
