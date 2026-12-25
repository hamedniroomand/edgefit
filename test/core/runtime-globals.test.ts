import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

import { check } from '@/core/check.ts';
import type { TargetReport } from '@/core/check.ts';
import type { TargetKey } from '@/types.ts';

interface Result {
  findings: string[];
  supported: string[];
  report: TargetReport | undefined;
}

/** Checks `entry.ts` of a new project that holds `files`. */
async function run(
  files: Record<string, string>,
  target: TargetKey = 'workerd',
  entry = 'entry.ts',
): Promise<Result> {
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-runtime-globals-'));
  for (const [file, source] of Object.entries({ 'package.json': '{"name":"app"}', ...files })) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), source);
  }
  const { reports } = await check({
    root,
    config: { targets: [target], entry, workerd: { wranglerConfig: false } },
    includeSupported: true,
  });
  const [report] = reports;
  return {
    findings: (report?.findings ?? []).map(finding => finding.api).toSorted(),
    supported: (report?.supported ?? []).map(item => item.api),
    report,
  };
}

const handler = (body: string): string =>
  `export default {\n  async fetch(request: Request, key: string) {\n${body}\n  },\n};\n`;

const example = handler(`
    const token = Deno.env.get('TOKEN');
    await Deno.readTextFile('./a.txt');
    Bun.file('x');
    return new Response(token);`);

const all = ['Bun.file', 'Deno.env.get', 'Deno.readTextFile'];
const denoOnly = ['Deno.env.get', 'Deno.readTextFile'];

describe('a bare read of Deno or Bun in a function of the project', () => {
  it.each([
    ['workerd', all],
    ['vercel-edge', all],
    ['bun', denoOnly],
    ['deno', ['Bun.file']],
    ['deno-deploy', ['Bun.file']],
    ['netlify-edge', ['Bun.file']],
  ] as const)('is an error on %s for each global it lacks', async (target, expected) => {
    const { findings, supported, report } = await run({ 'entry.ts': example }, target);
    expect(findings).toEqual(expected);
    expect(report?.findings.every(f => f.level === 'error' && f.category === 'unsupported')).toBe(
      true,
    );
    expect(supported.filter(api => expected.includes(api as never))).toEqual([]);
  });
});

describe('a use of Deno or Bun in a handler', () => {
  // The body of a handler, and what it gives on workerd.
  it.each([
    ['const { env } = Deno;\nreturn env.get(key);', ['Deno.env.get']],
    ["const d = Deno;\nreturn d.env.get('x');", ['Deno.env.get']],
    ['Deno.env.get(key);\nDeno.env.get(key);', ['Deno.env.get']],
    ['return Deno[key]();', ['Deno']],
    ['return Deno.env[key];', ['Deno.env']],
    ['if (Deno) return 1;', ['Deno']],
    ['return Deno?.env;', ['Deno']],
    ['return typeof Bun.file;', ['Bun']],
    ["return globalThis.Deno.env.get('x');", ['Deno.env.get']],
    ['try { Deno.env.get(key); } finally {}', ['Deno.env.get']],
    ['try { Deno.env.get(key); } catch (error) { throw error; }', ['Deno.env.get']],
    // The branch runs only without Deno, so the read throws.
    ["if (typeof Deno === 'undefined') Deno.exit();", ['Deno.exit']],
    // The check guards its own read only.
    ["if (typeof Deno !== 'undefined') Deno.exit();\nreturn Deno.env.get(key);", ['Deno.env.get']],
    // A kept check of one global says nothing about the other.
    ["const isBun = typeof Bun !== 'undefined';\nreturn [isBun, Deno.exit()];", ['Deno.exit']],
  ])('reports %j', async (body, expected) => {
    expect((await run({ 'entry.ts': handler(body) })).findings).toEqual(expected);
  });
});

describe('a handler that does not fail', () => {
  it.each([
    "if (typeof Deno !== 'undefined') Deno.env.get(key);",
    "if (typeof Deno !== 'undefined') { return () => Deno.env.get(key); }",
    "return typeof Deno !== 'undefined' ? Deno.env.get(key) : null;",
    "return typeof Deno !== 'undefined' && Deno.env.get(key);",
    "if (typeof Deno === 'undefined') return null;\nreturn Deno.env.get(key);",
    "if (typeof Deno === 'undefined') throw new Error();\nreturn () => Deno.env.get(key);",
    "const f = () => { if (typeof Deno === 'undefined') return; Deno.env.get(key); };\nf();",
    "if ('Deno' in globalThis) Deno.env.get(key);",
    "if (!('Deno' in globalThis)) return;\nDeno.env.get(key);",
    'globalThis.Deno?.env.get(key);',
    'if (globalThis.Deno) Deno.env.get(key);',
    'if (process.versions.deno) Deno.env.get(key);',
    'if (process.versions?.bun) Bun.file(key);',
    "if (navigator.userAgent.startsWith('Deno')) Deno.env.get(key);",
    'try { Deno.env.get(key); } catch {}',
    'try { await Deno.readTextFile(key); } catch {}',
    "const isDeno = typeof Deno !== 'undefined';\nif (isDeno) Deno.env.get(key);",
    'return typeof Deno;',
    "if (typeof globalThis.Deno !== 'undefined') Deno.exit();",
    "if (typeof Deno === 'undefined') {} else Deno.exit();",
    'if (process.versions?.deno !== undefined) Deno.exit();',
    'if (!process.versions.bun) return;\nreturn () => Bun.file(key);',
    'class A implements Deno.Reader {}\nreturn new A();',
    'const f = <T extends Bun.Server>(x: T): Deno.Conn => x as never;\nreturn f;',
    'return key as unknown as Deno.ServeOptions;',
    'return typeof Bun;',
    'declare const Deno: any;\nreturn Deno.env.get(key);',
    'const x: Deno.ServeOptions | undefined = undefined;\nreturn x;',
    'const Deno = { env: new Map() };\nreturn Deno.env.get(key);',
    'const run = (Deno: any) => Deno.env.get(key);\nreturn run({});',
    'function Bun() {}\nBun.file = 1;\nreturn Bun.file;',
    'class Deno { static env = 1 }\nreturn Deno.env;',
    'globalThis.Deno = {} as never;\nreturn Deno.env.get(key);',
    'globalThis.Deno ??= {} as never;\nreturn Deno.env.get(key);',
  ])('is quiet for %j', async body => {
    expect((await run({ 'entry.ts': handler(body) })).findings).toEqual([]);
  });
});

describe('a module that does not fail', () => {
  it.each([
    "const isDeno = () => typeof Deno !== 'undefined';\nexport default () => { if (isDeno()) Deno.exit(); };",
    "function read() { return Deno.env.get('x'); }\nexport default () => (typeof Deno !== 'undefined' ? read() : 1);",
    "export class A {\n  m() {\n    if (typeof Deno === 'undefined') return;\n    Deno.exit();\n  }\n}",
    "import type { Deno } from './types';\nexport default (x: Deno) => x;",
    "import { Deno, Bun } from './types';\nexport default () => [Deno.env, Bun.file];",
    "declare const Deno: any;\nexport default () => Deno.env.get('x');",
    'function setup() { globalThis.Deno = {} as never; }\nexport default () => { setup(); Deno.exit(); };',
    'export default () => Deno.exit();\nfunction setup() { globalThis.Deno = {} as never; }\nsetup();',
  ])('is quiet for the module %j', async source => {
    const files = { 'entry.ts': source, 'types.ts': 'export const Deno = {}, Bun = {};' };
    expect((await run(files)).findings).toEqual([]);
  });

  it('is quiet for a helper declared in the same file', async () => {
    const source =
      "function isBun() { return typeof Bun !== 'undefined'; }\nexport default () => { if (!isBun()) return; Bun.file('x'); };";
    expect((await run({ 'entry.ts': source })).findings).toEqual([]);
  });

  it('is quiet behind a check that another file holds in a const', async () => {
    const { findings } = await run({
      'env.ts': "export const isDeno = typeof Deno !== 'undefined';",
      'entry.ts': "import { isDeno } from './env';\nexport default () => isDeno && Deno.exit();",
    });
    expect(findings).toEqual([]);
  });
});

describe('a file that keeps a check of the runtime', () => {
  it.each([
    "const rt = typeof Deno !== 'undefined' ? 'deno' : 'node';\nexport default () => { if (rt === 'deno') Deno.exit(); };",
    "function name() { if (typeof Deno !== 'undefined') return 'deno'; return 'node'; }\nexport default () => { if (name() === 'deno') Deno.exit(); };",
    "let rt = 'node';\nif ('Deno' in globalThis) rt = 'deno';\nexport default () => (rt === 'deno' ? Deno.exit() : 1);",
    'const rt = { deno: !!process.versions.deno };\nexport default () => rt.deno && Deno.exit();',
    "export default () => { switch (true) { case typeof Deno !== 'undefined': return Deno.exit(); default: return 1; } };",
    "import assert from 'node:assert';\nexport default () => { assert(typeof Deno !== 'undefined'); Deno.exit(); };",
    "export default () => Deno.exit();\nexport const isDeno = typeof globalThis.Deno === 'object';",
  ])('is quiet for the module %j', async source => {
    expect((await run({ 'entry.ts': source })).findings).toEqual([]);
  });
});

describe('a read outside the code of the project', () => {
  it.each([
    'export class A {\n  m() {\n    Deno.exit();\n  }\n}',
    'export class A {\n  m = () => Deno.exit();\n}',
    'export async function f() {\n  return () => Deno.exit();\n}',
  ])('is an error in %j', async source => {
    expect((await run({ 'entry.ts': source })).findings).toEqual(['Deno.exit']);
  });

  it.each(['workerd', 'bun', 'deno'] as const)(
    'is left to the package rule in a package on %s',
    async target => {
      const files = {
        'entry.ts': "import { f } from 'lib';\nexport default () => f();",
        'node_modules/lib/package.json': '{"name":"lib","version":"1.0.0","main":"index.js"}',
        'node_modules/lib/index.js':
          "export function f() {\n  Deno.env.get('x');\n  Bun.file('x');\n}",
      };
      expect((await run(files, target)).findings).toEqual([]);
    },
  );

  it('is not listed as supported when a package reads it where it is missing', async () => {
    const files = {
      'entry.ts': "import { f } from 'lib';\nexport default () => f();",
      'node_modules/lib/package.json': '{"name":"lib","version":"1.0.0","main":"index.js"}',
      'node_modules/lib/index.js': "export function f() {\n  Deno.env.get('x');\n}",
    };
    expect((await run(files)).supported).toEqual([]);
  });

  it('is left to the package rule in build output without a sourcemap', async () => {
    const files = {
      'dist/nitro.json': '{}',
      'dist/index.js': "export default () => Deno.env.get('x');\n",
    };
    expect((await run(files, 'workerd', 'dist/index.js')).findings).toEqual([]);
  });

  it('does not change the rule of window and document', async () => {
    const source = 'export default () => [window.name, document.title];';
    expect((await run({ 'entry.ts': source })).findings).toEqual([]);
  });
});
