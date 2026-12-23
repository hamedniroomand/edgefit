import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

import { check } from '@/core/check.ts';
import type { TargetKey } from '@/types.ts';
import { usagesOf } from '~/helpers.ts';

const cjs = "const fs = require('fs');\nconst path = require('path');\n";
const esm =
  "import fs from 'node:fs';\nimport { readFile } from 'node:fs/promises';\nimport { join } from 'node:path';\nimport { fileURLToPath } from 'node:url';\n";

function fileReads(source: string, file = 'src/input.js'): string[] {
  return usagesOf(source, file).filter(usage => usage.startsWith('file '));
}

const read = 'file node:fs.readFileSync(<package file>)';

describe('a read of a file of the package', () => {
  it.each([
    ['__dirname with path.join', "fs.readFileSync(path.join(__dirname, 'x.css'));"],
    ['__dirname with path.resolve', "fs.readFileSync(path.resolve(__dirname, '../x.css'));"],
    ['a join with a name', 'fs.readFileSync(path.join(__dirname, "dir", name));'],
    ['__filename', 'fs.readFileSync(__filename);'],
    ['a + join', "fs.readFileSync(__dirname + '/x.css');"],
    ['a template', 'fs.readFileSync(`${__dirname}/x.css`);'],
    ['a const', "const file = path.join(__dirname, 'x.css');\nfs.readFileSync(file);"],
    [
      'two consts',
      "const dir = __dirname;\nconst file = dir + '/x.css';\nfs.readFileSync(file, 'utf8');",
    ],
    [
      'a read in a function',
      "function load() {\n  return fs.readFileSync(path.join(__dirname, 'x'));\n}",
    ],
  ])('is recorded for %s', (_name, code) => {
    expect(fileReads(`${cjs}${code}\n`)).toEqual([read]);
  });

  it.each([
    ['fs.readFile', "fs.readFile(path.join(__dirname, 'x'), done);", 'node:fs.readFile'],
    [
      'createReadStream',
      "fs.createReadStream(path.join(__dirname, 'x'));",
      'node:fs.createReadStream',
    ],
    [
      'fs.promises',
      "fs.promises.readFile(path.join(__dirname, 'x'));",
      'node:fs.promises.readFile',
    ],
  ])('is recorded for %s', (_name, code, display) => {
    expect(fileReads(`${cjs}${code}\n`)).toEqual([`file ${display}(<package file>)`]);
  });

  it.each([
    ['new URL', "fs.readFileSync(new URL('./x.css', import.meta.url));"],
    ['fileURLToPath', "fs.readFileSync(fileURLToPath(new URL('./x.css', import.meta.url)));"],
    ['import.meta.dirname', "fs.readFileSync(join(import.meta.dirname, 'x.css'));"],
    ['fs/promises', "await readFile(new URL('x.css', import.meta.url));"],
  ])('is recorded in a module for %s', (_name, code) => {
    const [found] = fileReads(`${esm}${code}\n`, 'src/input.mjs');
    expect(found).toMatch(/^file node:fs(\/promises)?\.readFile(Sync)?\(<package file>\)$/u);
  });
});

describe('a read that is not of a file of the package', () => {
  it.each([
    ['a path the user gives', 'fs.readFileSync(file);'],
    ['a path from the working directory', "fs.readFileSync(path.join(process.cwd(), 'x'));"],
    ['a resolve with an absolute part', "fs.readFileSync(path.resolve(__dirname, '/etc/x'));"],
    ['a resolve with a name', 'fs.readFileSync(path.resolve(__dirname, name));'],
    [
      'a name that hides __dirname',
      "function f(__dirname) {\n  fs.readFileSync(__dirname + '/x');\n}",
    ],
    [
      'a join that is not of node:path',
      "const join = (a, b) => b;\nfs.readFileSync(join(__dirname, 'x'));",
    ],
    ['a let', "let file = __dirname + '/x';\nfs.readFileSync(file);"],
    ['a string that ends with the directory', "fs.readFileSync('/x' + __dirname);"],
    ['a URL from the root', "fs.readFileSync(new URL('/etc/x', import.meta.url));"],
    ['a URL with a scheme', "fs.readFileSync(new URL('file:///etc/x', import.meta.url));"],
    ['a URL with a host', "fs.readFileSync(new URL('//host/x', import.meta.url));"],
    ['a URL from the root after a space', "fs.readFileSync(new URL(' /etc/x', import.meta.url));"],
    ['a scheme split by a tab', "fs.readFileSync(new URL('fi\\tle:///etc/x', import.meta.url));"],
    ['a URL from a name', 'fs.readFileSync(new URL(name, import.meta.url));'],
    ['a write', "fs.writeFileSync(path.join(__dirname, 'x'), 'y');"],
    ['existsSync, which does not throw', "fs.existsSync(path.join(__dirname, 'x'));"],
    ['a function that is not of fs', "read(path.join(__dirname, 'x'));"],
  ])('is not recorded for %s', (_name, code) => {
    expect(fileReads(`${cjs}${code}\n`)).toEqual([]);
  });
});

async function findingsOn(target: TargetKey, reader: string): Promise<string[]> {
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-files-'));
  const files = {
    'package.json': '{"name":"app","private":true}',
    'src/index.js': "import 'pkg';\n",
    'node_modules/pkg/package.json': '{"name":"pkg","main":"index.js"}',
    'node_modules/pkg/index.js': `const fs = require('fs');\nconst path = require('path');\n${reader}\n`,
  };
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), text);
  }
  const result = await check({ root, config: { targets: [target], entry: 'src/index.js' } });
  const report = result.reports[0];
  const describe = (finding: { level: string; api: string }, tag = ''): string =>
    `${finding.level} ${finding.api}${tag}`;
  return [
    ...(report?.findings ?? []).map(finding => describe(finding)),
    ...(report?.guarded ?? []).map(finding => describe(finding, ' [guarded]')),
  ].filter(text => text.includes('<package file>') || text.includes('node:fs'));
}

const style = "const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');";

describe('the finding for a read of a file of the package', () => {
  it.each(['workerd', 'netlify-edge'] as const)('is an error on %s', async target => {
    expect(await findingsOn(target, style)).toEqual(['error node:fs.readFileSync(<package file>)']);
  });

  it.each(['bun', 'deno', 'deno-deploy'] as const)('is not reported on %s', async target => {
    expect(await findingsOn(target, style)).toEqual([]);
  });

  it('gives way on vercel-edge to the finding for node:fs itself', async () => {
    const found = await findingsOn('vercel-edge', style);
    expect(found.some(text => text.includes('<package file>'))).toBe(false);
    expect(found.length).toBeGreaterThan(0);
  });

  it('is guarded by a try whose catch does not throw again', async () => {
    const reader = `let css;\ntry {\n  ${style.replace('const css', 'css')}\n} catch {\n  css = '';\n}`;
    expect(await findingsOn('workerd', reader)).toEqual([
      'error node:fs.readFileSync(<package file>) [guarded]',
    ]);
  });
});
