import { cpSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

import { run } from '@/cli/run.ts';
import { check } from '@/core/check.ts';
import { checkPackage } from '@/package/check-package.ts';
import { captureIo, fixture } from '~/helpers.ts';

import { entry, newSettings, objectConfig, project } from './cloudflare-project.ts';

const appendsLoad = `import { appendFileSync } from 'node:fs';
appendFileSync(new URL('loads.txt', import.meta.url), 'x');
${objectConfig(newSettings)}`;

const temporaryFiles = (root: string): string[] =>
  readdirSync(root).filter(file => file.endsWith('.mjs'));
const loads = (root: string): string => {
  const file = path.join(root, 'loads.txt');
  return existsSync(file) ? readFileSync(file, 'utf8') : '';
};

const worker = (fields: string): string => `export default { worker: { ${fields} } };`;

const broken: [string, string, string][] = [
  [
    'throws',
    "throw new Error('no settings here');",
    'Could not load cloudflare.config.ts: no settings here',
  ],
  [
    'has a function that throws',
    "export default () => { throw new Error('bad mode'); };",
    'bad mode',
  ],
  ['has no default export', 'export const config = {};', 'It has no default export.'],
  ['does not compile', 'export default {', 'Could not load cloudflare.config.ts: Build failed'],
  ['exports text', "export default 'x';", '"default export" should be a config object but got "x"'],
  ['has no Worker', 'export default {};', '"worker" should be an object but got undefined'],
  ['has no date', worker(''), '"worker.compatibilityDate" should be a string but got undefined'],
  ['has a number as the date', worker('compatibilityDate: 1'), 'should be a string but got 1'],
  [
    'has text as the flags',
    worker("compatibilityDate: '2026-04-24', compatibilityFlags: 'nodejs_compat'"),
    '"worker.compatibilityFlags" should be an array of strings',
  ],
  ['has a number as the entry', worker('entrypoint: 1'), '"worker.entrypoint" should be a path'],
];

describe('a cloudflare.config.ts that cannot be read', () => {
  it.each(broken)('stops the run with exit code 2 when it %s', async (_name, text, message) => {
    const root = project({ 'cloudflare.config.ts': text });
    const io = captureIo(root);
    expect(await run(['check', '--entry', entry], io)).toBe(2);
    expect(io.errors()).toContain(message);
    expect(temporaryFiles(root)).toEqual([]);
  });

  it('says that cf is not installed', async () => {
    const text = `import { defineConfig } from 'cf/config'; ${worker('').replace('export default', 'export const a =')} export default defineConfig(a);`;
    const root = project({ 'cloudflare.config.ts': text }, false);
    const io = captureIo(root);
    expect(await run(['check'], io)).toBe(2);
    expect(io.errors()).toContain('the package "cf" for `cf/config` is not installed.');
    expect(temporaryFiles(root)).toEqual([]);
  });
});

describe('loading cloudflare.config.ts', () => {
  it('happens once for a run with workerd, and leaves no file', async () => {
    const root = project({ 'cloudflare.config.ts': appendsLoad });
    await check({ root, config: { targets: ['workerd', 'bun', 'workerd'], entry } });
    expect(loads(root)).toBe('x');
    expect(temporaryFiles(root)).toEqual([]);
    await check({ root, config: {} });
    expect(loads(root)).toBe('xx');
  });

  it('does not happen for a run without workerd', async () => {
    const root = project({ 'cloudflare.config.ts': appendsLoad });
    await check({ root, config: { targets: ['bun', 'deno'], entry } });
    expect(loads(root)).toBe('');
  });

  it('does not happen for the package command', { timeout: 60_000 }, async () => {
    const root = project({ 'cloudflare.config.ts': appendsLoad });
    cpSync(fixture('packages/plain'), root, { recursive: true });
    const result = await checkPackage(root, { targets: ['workerd'] });
    expect(result.summary).toEqual({ workerd: 'pass' });
    expect(loads(root)).toBe('');
  });
});
