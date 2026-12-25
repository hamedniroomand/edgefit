import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

import { check } from '@/core/check.ts';
import type { TargetReport } from '@/core/check.ts';
import type { TargetKey } from '@/types.ts';

const bytes = 'new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])';
const handler = (body: string): string =>
  `export default { async fetch() { ${body}; return new Response('ok') } };\n`;
const top = (body: string): string => `${body};\n${handler('')}`;

interface Settings {
  target?: TargetKey;
  date?: string;
  flags?: string[];
}

async function report(
  files: string | Record<string, string>,
  { target = 'workerd', date = '2026-12-01', flags = [] }: Settings = {},
): Promise<TargetReport> {
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-startup-'));
  const all = typeof files === 'string' ? { 'index.js': files } : files;
  for (const [file, text] of Object.entries(all)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  const workerd = { wranglerConfig: false as const, compatibilityDate: date };
  const { reports } = await check({
    root,
    config: {
      targets: [target],
      entry: 'index.js',
      workerd: { ...workerd, compatibilityFlags: flags },
    },
  });
  const [found] = reports;
  if (found === undefined) {
    throw new Error('no report');
  }
  return found;
}

async function apis(
  files: string | Record<string, string>,
  settings?: Settings,
): Promise<string[]> {
  const { findings } = await report(files, settings);
  return findings.map(finding => finding.api);
}

// Each of these was run on workerd 1.20261217.1, and each throws in a request.
const inRequest: [string, string][] = [
  ["eval('1')", 'eval'],
  ["(0, eval)('1')", 'eval'],
  ["globalThis.eval('1')", 'eval'],
  ['eval(1)', 'eval'],
  ["const run = eval; run('1')", 'eval'],
  ["new Function('return 1')", 'Function(string)'],
  ["Function('a', 'return a')", 'Function(string)'],
  ["new (async () => {}).constructor('return 1')", 'Function(string)'],
  [`await WebAssembly.compile(${bytes})`, 'WebAssembly.compile'],
  [`const compile = WebAssembly.compile; compile(${bytes})`, 'WebAssembly.compile'],
  [`new WebAssembly.Module(${bytes})`, 'WebAssembly.Module(bytes)'],
  [`await WebAssembly.instantiate(${bytes})`, 'WebAssembly.instantiate(bytes)'],
  [`WebAssembly.instantiate(${bytes}).then(run => run)`, 'WebAssembly.instantiate(bytes)'],
];

// And each of these works as a module loads at a date from 2025-06-01.
const atLoad: string[] = [
  "eval('1')",
  "new Function('return 1')",
  "new (async () => {}).constructor('return 1')",
  `new WebAssembly.Module(${bytes})`,
  `WebAssembly.compile(${bytes})`,
  `WebAssembly.instantiate(${bytes})`,
  "if (Math.random) { eval('1') }",
  'for (const key in { a: 1 }) eval(key)',
  "(function () { eval('1') })()",
  "!function () { eval('1') }()",
  "(() => eval('1')).call(null)",
  "[1].forEach(() => eval('1'))",
  "class A { static id = eval('1') }",
  "class A { static { eval('1') } }",
];

const nothing: string[] = [
  "Function('return this')()",
  "(function () {}).constructor('return this')()",
  'new Function()',
  'eval(); eval(undefined)',
  'const run = eval; typeof eval',
  "const Function = () => 1; Function('a')",
  'WebAssembly.validate(new Uint8Array())',
  "import wasm from './x.wasm'; await WebAssembly.instantiate(wasm)",
  'export const init = source => { if (!(source instanceof WebAssembly.Module)) source = new WebAssembly.Module(source); return source; }',
];

describe('code built from a string or from bytes on workerd', () => {
  it.each(inRequest)('is a finding in a handler for %s', async (body, api) => {
    expect(await apis(handler(body))).toEqual([api]);
  });

  it.each(atLoad)('is no finding as the module loads for %s', async body => {
    expect(await apis(top(body))).toEqual([]);
  });

  it.each(nothing)('is no finding anywhere for %s', async body => {
    expect(await apis({ 'index.js': top(body), 'x.wasm': '' })).toEqual([]);
  });

  it.each([
    "class A { id = eval('1') }",
    "function f(a = eval('1')) {}",
    "function f() { eval('1') } f()",
  ])('counts %s as code that runs later', async body => {
    expect(await apis(top(body))).toEqual(['eval']);
  });

  it('keeps a feature test in a try guarded', async () => {
    const found = await report(handler("try { new Function('') } catch {}"));
    expect(found.findings).toEqual([]);
    expect(found.guarded.map(finding => finding.api)).toEqual(['Function(string)']);
  });

  it.each([`await WebAssembly.compile(${bytes})`, `await WebAssembly.instantiate(${bytes})`])(
    'is a finding for a top-level %s, which never finishes',
    async body => {
      const [finding] = (await report(top(body))).findings;
      expect(finding?.detail).toContain('does not finish in a top-level await');
    },
  );
});

describe('what counts as code that compiles bytes or strings', () => {
  it('does not take a test for a class of the same name as a test for a module', async () => {
    const init =
      'import lib from "./lib.js"; export const init = source => (source instanceof lib.Module ? source : new WebAssembly.Module(source));';
    const files = { 'index.js': top(init), 'lib.js': 'export default { Module: class {} };' };
    expect(await apis(files)).toEqual(['WebAssembly.Module(bytes)']);
  });

  it('is no finding in a module that the bundler drops', async () => {
    const files = {
      'index.js': `import './lib/index.js';\n${handler('')}`,
      'lib/package.json': '{ "sideEffects": false }',
      'lib/index.js': "eval('1');\nexport const run = code => new Function(code);",
    };
    expect(await apis(files, { date: '2025-01-01' })).toEqual([]);
  });
});

describe('the date and the flags of code from a string', () => {
  const closed: [string, Settings][] = [
    ['an old date', { date: '2025-05-31' }],
    ['the disallow flag', { flags: ['disallow_eval_during_startup'] }],
  ];

  it.each(closed)('reports a call as the module loads with %s', async (_name, settings) => {
    const [finding] = (await report(top("eval('1')"), settings)).findings;
    expect(finding).toMatchObject({
      level: 'error',
      category: 'unsupported',
      suggestion: { kind: 'setting' },
    });
    expect(finding?.detail).toContain('before compatibility date 2025-06-01');
  });

  it('allows it from the date, and with the flag at an older one', async () => {
    expect(await apis(top("eval('1')"), { date: '2025-06-01' })).toEqual([]);
    const flags = ['allow_eval_during_startup'];
    expect(await apis(top("eval('1')"), { date: '2025-01-01', flags })).toEqual([]);
  });

  it.each(['bun', 'deno', 'netlify-edge'] as const)('says nothing on %s', async target => {
    const body = `eval('1'); new Function('a'); new WebAssembly.Module(${bytes})`;
    expect(await apis(handler(body), { target })).toEqual([]);
  });

  it('adds no new form on vercel-edge', async () => {
    const body = `new (async () => {}).constructor('a'); new WebAssembly.Module(${bytes})`;
    expect(await apis(handler(body), { target: 'vercel-edge' })).toEqual([]);
  });
});

/** A project that uses the package `lib`, which holds `code`. */
const withLib = (
  code: string,
  use = "import { run } from 'lib';\nrun('1');\n",
): Record<string, string> => ({
  'index.js': `${use}${handler('')}`,
  'node_modules/lib/package.json':
    '{ "name": "lib", "version": "1.0.0", "type": "module", "exports": "./index.js" }',
  'node_modules/lib/index.js': code,
});
const runsCode = 'export function run(code) { return new Function(code); }\n';

describe('a function of a package that builds code from a string', () => {
  it('is a warning, because the project may call it as a module loads', async () => {
    const [finding] = (await report(withLib(runsCode))).findings;
    expect(finding).toMatchObject({
      api: 'Function(string)',
      category: 'mismatch',
      level: 'warning',
      suggestion: { kind: 'change' },
    });
    expect(finding?.detail).toContain('works only in a call as a module loads');
  });

  it('is an error where it always fails', async () => {
    const levels = async (all: Record<string, string>, settings?: Settings): Promise<string[]> =>
      (await report(all, settings)).findings.map(finding => finding.level);
    expect(await levels(withLib(runsCode), { date: '2025-05-31' })).toEqual(['error']);
    const late = {
      ...withLib(runsCode, ''),
      'index.js': handler("(await import('lib')).run('1')"),
    };
    expect(await levels(late)).toEqual(['error']);
  });

  it('stays guarded in a try', async () => {
    const code =
      "export function run() { try { new Function(''); return true; } catch { return false; } }";
    const found = await report(withLib(code));
    expect(found.findings).toEqual([]);
    expect(found.guarded.map(finding => finding.api)).toEqual(['Function(string)']);
  });
});

describe('a module that a function of a package loads', () => {
  it('is a warning when a function of the package loads the module', async () => {
    const lazy = {
      ...withLib("export function run(code) { return require('./compile.cjs')(code); }"),
      'node_modules/lib/compile.cjs': 'module.exports = code => new Function(code);',
      'node_modules/lib/package.json': '{ "name": "lib", "version": "1.0.0", "main": "index.js" }',
    };
    const levels = async (all: Record<string, string>): Promise<string[]> =>
      (await report(all)).findings.map(finding => finding.level);
    expect(await levels(lazy)).toEqual(['warning']);
    // A handler that loads the package runs all of it in a request.
    const late = { ...lazy, 'index.js': handler("(await import('lib')).run('1')") };
    expect(await levels(late)).toEqual(['error']);
  });
});

describe('a module that only a handler loads', () => {
  const run = "export const value = eval('1');\n";

  it.each([
    ['an import()', `await import('./m.js')`],
    ['a require()', `require('./m.js')`],
  ])('is a finding after %s in a handler', async (_name, load) => {
    expect(await apis({ 'index.js': handler(load), 'm.js': run })).toEqual(['eval']);
  });

  it.each([
    ['a static import', `import './m.js';\n${handler('')}`],
    ['an import() in a branch', top(`if (Math.random) { await import('./m.js') }`)],
    ['a require() in a try', top(`try { require('./m.js') } catch {}`)],
  ])('is no finding after %s', async (_name, index) => {
    expect(await apis({ 'index.js': index, 'm.js': run })).toEqual([]);
  });
});
