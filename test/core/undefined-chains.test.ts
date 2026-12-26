import { describe, expect, it } from 'vite-plus/test';

import { collectFindings, defaultLevels } from '@/core/findings.ts';
import { extractUsages } from '@/extract/index.ts';
import { diffFails, diffReports } from '@/report/diff.ts';
import type { JsonReport } from '@/report/json.ts';
import type { Target } from '@/targets/index.ts';
import type { Category, Finding, Level } from '@/types.ts';
import { stubTarget } from '~/helpers.ts';

const names = new Set(['process', 'global', 'globalThis', 'self', 'Deno', 'document']);

/** A target without `document` and `Deno`. */
const missing: Target = {
  ...stubTarget(),
  lookup: api =>
    api.path[0] === 'document' || api.path[0] === 'Deno' || api.module === 'fs'
      ? { status: 'unsupported', absent: true }
      : { status: 'supported' },
};

function collect(
  code: string,
  target: Target = missing,
  levels: Record<Category, Level> = defaultLevels,
): { findings: Finding[]; guarded: Finding[] } {
  const usages = extractUsages('src/input.js', code, { globals: names, nodeEnv: 'production' });
  const module = { file: 'src/input.js', package: undefined, chain: ['src/input.js'], usages };
  return collectFindings([module], { target, levels, ignore: [] });
}

/** The levels of the findings for the call behind the `?.`, and how many are guarded. */
function outcome(code: string): string[] {
  const { findings, guarded } = collect(code);
  return [...findings.map(finding => finding.level), ...guarded.map(() => 'guarded')];
}

const inFunction = (body: string): string =>
  `import g from './g.js';\nexport async function f(items) { ${body} }`;

const chains: [string, string][] = [
  ['document', "globalThis.document?.querySelector('a')"],
  ['Deno', 'globalThis.Deno?.env.toObject()'],
];

/** Where the value of a chain goes, with `X` for the chain. */
const goesOn: [string, string][] = [
  ['returned', 'return X;'],
  ['read further in the chain', "return X?.getAttribute('x');"],
  ['passed to a call', 'g(X);'],
  ['returned after `await`', 'return await X;'],
  ['tested after `await`', 'if (await X) g();'],
  ['returned through a `const`', 'const el = X; return el;'],
  ['read from a `const` that is tested', 'const el = X; if (el) return el.id;'],
  ['read from a `const` after `!`', 'const p = X; if (!p) return; return p.then(g);'],
  ['read from a `const` with `&&`', 'const el = X; return el && el.id;'],
  ['read from a `const` with `?.`', 'const el = X; g(el?.a); return el.id;'],
  ['read from a `const` with `typeof`', "const el = X; if (typeof el === 'object') el.run();"],
  ['read from a `const` with `Boolean`', 'const el = X; if (Boolean(el)) el.run();'],
  ['tested through another `const`', 'const el = X; const ok = items && el; if (ok) return el.id;'],
  ['asserted with `&&`', 'const el = X; g(items && el); return el.id;'],
  ['called from a `const` with `?.`', 'const el = X; el?.(); return el.id;'],
  ['switched on from a `const`', 'const el = X; switch (el) { case undefined: return; } el.id;'],
  ['a `const` that a loop declares again', 'const el = X; for (const el of items) el.id; g(el);'],
  ['a `const` that a `for` declares again', 'const el = X; for (let el = g(); ; ) el.id;'],
  ['a `const` that a `catch` declares again', 'const el = X; try { g(el); } catch (el) { el.id; }'],
  [
    'a `const` that a `switch` declares again',
    'const el = X; switch (g(el)) { case 1: const el = g(); el.id; }',
  ],
  ['a `const` that a class declares again', 'const el = X; g(el, class el { a = el.id; });'],
  ['compared from a `const`', 'const el = X; if (el != null) el.run();'],
  ['spread into an object', 'return { ...X };'],
  ['the left side of `instanceof`', 'return X instanceof Object;'],
  ['the left side of `+`', "return X + '';"],
  ['assigned to a `let`', 'let el = X; el.id;'],
  ['assigned to a member', 'g.el = X;'],
  ['put in an array', 'return [X];'],
  ['thrown', 'throw X;'],
  ['the object of `for…in`', 'for (const key in X) g(key);'],
  [
    'a `const` that another block declares again',
    'const el = X; { const el = g(); el.id; } g(el);',
  ],
  ['a `const` that a parameter declares again', 'const el = X; g(items.map(el => el.id), el);'],
  ['a `const` whose name is a property', 'const el = X; g(el, items.el.id);'],
];

const breaks: [string, string][] = [
  ['read behind parentheses', '(X).id;'],
  ['written behind parentheses', '(X).id = 1;'],
  ['read with a computed key', '(X)[g];'],
  ['called', '(X)();'],
  ['used with `new`', 'new (X)();'],
  ['used as a tag', '(X)`a`;'],
  ['destructured', 'const { id } = X; g(id);'],
  ['destructured as a list after `await`', 'const [a] = await X; g(a);'],
  ['delegated to', 'g(function* () { yield* X; });'],
  ['assigned to a pattern', 'let a; ({ a } = X); g(a);'],
  ['spread into an array', 'return [...X];'],
  ['spread into a call', 'g(...X);'],
  ['the list of `for…of`', 'for (const x of X) g(x);'],
  ['the right side of `in`', "return 'a' in X;"],
  ['the right side of `instanceof`', 'return g instanceof X;'],
  ['a parent class', 'return class extends (X) {};'],
  ['read after `await`', 'return (await X).length;'],
  ['read behind `?? null`', 'return (X ?? null).id;'],
  ['read behind a comma', 'return (0, X).id;'],
  ['read from a `const` of an `await`', 'const t = await X; return t.length;'],
  ['read from a `const`', 'const el = X; return el.id;'],
  [
    'read from a `const` after a `Boolean` of the file',
    'const Boolean = g; const el = X; Boolean(el); return el.id;',
  ],
  ['read from a `const` in a closure', 'const el = X; return () => el.id;'],
  ['destructured from a `const`', 'const el = X; const { id } = el; g(id);'],
  ['read from a `const` beside another one', 'const el = X; { const el = 1; if (el) g(); } el.id;'],
];

describe.each(chains)('a chain on `globalThis.%s` whose value goes on', (_name, chain) => {
  const run = (body: string): string[] => outcome(inFunction(body.replaceAll('X', chain)));

  it.each(goesOn)('is a warning when it is %s', (_label, body) => {
    expect(run(body)).toEqual(['warning']);
  });

  it.each(breaks)('is an error when it is %s', (_label, body) => {
    expect(run(body)).toEqual(['error']);
  });

  it.each([
    ['destructured with a fallback', 'const { id } = X ?? {}; g(id);'],
    ['awaited in a statement', 'await X;'],
  ])('is guarded when it is %s', (_label, body) => {
    expect(run(body)).toEqual(['guarded']);
  });
});

describe('a `const` at the top of a file', () => {
  const chain = "globalThis.document?.querySelector('a')";

  it.each([
    ['exported', `export const el = ${chain};\nel.id;`],
    ['exported later', `const el = ${chain};\nel.id;\nexport { el };`],
  ])('is a warning when it is %s', (_label, code) => {
    expect(outcome(code)).toEqual(['warning']);
  });

  it('is an error when it is read and not exported', () => {
    expect(outcome(`const el = ${chain};\nexport const f = () => el.id;`)).toEqual(['error']);
  });
});

describe('a compiled `?.` chain', () => {
  const short = "(_a = globalThis.document) == null ? void 0 : _a.q('a')";
  const long = "(_a = globalThis.document) === null || _a === void 0 ? void 0 : _a.q('a')";
  const two =
    "(_b = (_a = globalThis.document) == null ? void 0 : _a.q('a')) == null ? void 0 : _b.r()";

  it.each([
    ['one temp', short],
    ['strict compares', long],
    ['two temps', two],
  ])('is a warning when it is returned, with %s', (_label, chain) => {
    expect(outcome(`export function f() { var _a, _b; return ${chain}; }`)).toEqual(['warning']);
  });

  it.each([
    ['one temp', short],
    ['strict compares', long],
    ['two temps', two],
  ])('is an error when its value is read, with %s', (_label, chain) => {
    expect(outcome(`export function f() { var _a, _b; return (${chain}).id; }`)).toEqual(['error']);
  });
});

describe('a `?.` chain that stays an error', () => {
  it.each([
    ['after a plain `.`', 'export const f = () => globalThis.document.body?.q();'],
    ['on a `let` alias', 'let g = globalThis;\nexport const f = () => g.document?.q();'],
    ['on a bare name', 'export const f = () => document?.q();'],
    ['on a module', "import fs from 'node:fs';\nexport const f = () => fs?.watch('.');"],
  ])('is one %s', (_label, code) => {
    const { findings } = collect(code);
    expect(findings).not.toHaveLength(0);
    expect(findings.every(finding => finding.level === 'error')).toBe(true);
  });

  it('is one on a target that has the global', () => {
    const present: Target = {
      ...stubTarget(
        { '*globals*.navigator.locks.request': { status: 'unsupported' } },
        [],
        ['navigator'],
      ),
    };
    const code = "export const f = () => globalThis.navigator?.locks.request('x');";
    expect(collect(code, present).findings.map(finding => finding.level)).toEqual(['error']);
  });
});

describe('the warning for a value that goes on', () => {
  const chain = "globalThis.document?.querySelector('a')";
  const warning = `export const f = () => ${chain};`;
  const both = `${warning}\nexport const h = () => (${chain}).id;`;

  it('says what happens', () => {
    expect(collect(warning).findings.map(finding => finding.message)).toEqual([
      'document.querySelector does not run: `document` is missing on workerd, so this expression gives `undefined`',
    ]);
  });

  it('stays a warning when the category is an error', () => {
    const levels = { ...defaultLevels, unsupported: 'error' as const };
    expect(collect(warning, missing, levels).findings.map(finding => finding.level)).toEqual([
      'warning',
    ]);
  });

  it('does not hide an error for the same API', () => {
    expect(collect(both).findings.map(finding => finding.level)).toEqual(['error', 'warning']);
  });

  it('does not hide an error for the object of the API', () => {
    const code = `${warning}\nexport const h = () => new globalThis.document();`;
    expect(collect(code).findings.map(finding => [finding.api, finding.level])).toEqual([
      ['document', 'error'],
      ['document.querySelector', 'warning'],
    ]);
  });

  it('leaves an error for the same API new in `diff`', () => {
    const report = (code: string): JsonReport => ({
      version: 2,
      skipped: [],
      targets: [{ key: 'workerd', entries: [], findings: collect(code).findings }],
    });
    const diff = diffReports(report(warning), report(both));
    expect(diff.added.map(finding => finding.level)).toEqual(['error']);
    expect(diffFails(diff, 'new-errors')).toBe(true);
  });
});
