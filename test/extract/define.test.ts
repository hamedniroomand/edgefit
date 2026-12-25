import { parseSync } from 'oxc-parser';
import type { Node } from 'oxc-parser';
import { describe, expect, it } from 'vite-plus/test';

import { applyDefines } from '@/extract/defines.ts';
import { extractUsages } from '@/extract/index.ts';

const fs = "import fs from 'node:fs';\n";

const uses = (source: string, define: Record<string, string>, file = 'src/input.ts'): string[] =>
  extractUsages(file, source, {
    globals: new Set(['process']),
    nodeEnv: 'production',
    define,
  }).map(usage => usage.display);

const isNode = { IS_NODE: 'false' };

const runs = (source: string, define: Record<string, string> = isNode): boolean =>
  uses(`${fs}${source}`, define).includes('node:fs.watch');

describe('a define of the bundler config', () => {
  it.each([
    "if (IS_NODE) { fs.watch('x') }",
    "if (IS_NODE === true) fs.watch('x');",
    "if (!IS_NODE) noop(); else fs.watch('x');",
    "IS_NODE && fs.watch('x');",
    "IS_NODE ? fs.watch('x') : noop();",
    "function f() { if (!IS_NODE) return; fs.watch('x'); }",
  ])('removes the branch that does not run: %s', source => {
    expect(runs(source)).toBe(false);
    expect(runs(source, { IS_NODE: 'true' })).toBe(true);
    expect(runs(source, {})).toBe(true);
  });

  it.each([
    "if (!IS_NODE) { fs.watch('x') }",
    "if (IS_NODE === false) fs.watch('x');",
    "IS_NODE || fs.watch('x');",
  ])('keeps the branch that runs: %s', source => {
    expect(runs(source)).toBe(true);
  });

  it.each([
    "if (process.env.MODE === 'node') fs.watch('x');",
    "if (process.env['MODE'] === 'node') fs.watch('x');",
    "if (process?.env?.MODE === 'node') fs.watch('x');",
    "if (import.meta.env.MODE === 'node') fs.watch('x');",
  ])('replaces a dotted name: %s', source => {
    const define = { 'process.env.MODE': '"edge"', 'import.meta.env.MODE': '"edge"' };
    expect(runs(source, define)).toBe(false);
    expect(runs(source, {})).toBe(true);
  });
});

describe('the names that a define replaces', () => {
  it('reads the type of a value', () => {
    expect(runs("if (typeof IS_NODE === 'undefined') fs.watch('x');")).toBe(false);
  });

  it('reads a number and null', () => {
    expect(runs("if (LEVEL > 1 || LEVEL === 2) fs.watch('x');", { LEVEL: '1' })).toBe(true);
    expect(runs("if (LEVEL === 2) fs.watch('x');", { LEVEL: '1' })).toBe(false);
    expect(runs("if (HOST != null) fs.watch('x');", { HOST: 'null' })).toBe(false);
  });

  it.each([
    "function f(IS_NODE) { if (IS_NODE) fs.watch('x'); }",
    "const IS_NODE = check(); if (IS_NODE) fs.watch('x');",
    "import { IS_NODE } from './env.ts'; if (IS_NODE) fs.watch('x');",
    "{ let IS_NODE = check(); if (IS_NODE) fs.watch('x'); }",
    "function f() { if (IS_NODE) fs.watch('x'); var IS_NODE = check(); }",
    "try { a() } catch (IS_NODE) { if (IS_NODE) fs.watch('x'); }",
    "for (const IS_NODE of list) if (IS_NODE) fs.watch('x');",
    "if (globalThis.IS_NODE) fs.watch('x');",
    "if (options.IS_NODE) fs.watch('x');",
  ])('leaves a name that is not free: %s', source => {
    expect(runs(source)).toBe(true);
  });
});

describe('the places that a define leaves', () => {
  it('keeps a dotted name whose first part is imported or declared', () => {
    const define = { 'process.env.MODE': '"edge"' };
    const test = "if (process.env.MODE === 'node') fs.watch('x');";
    expect(runs(`import process from 'node:process';\n${test}`, define)).toBe(true);
    expect(runs(`function f(process) { ${test} }`, define)).toBe(true);
  });

  it('treats a name of `declare const` as free', () => {
    expect(runs("declare const IS_NODE: boolean;\nif (IS_NODE) fs.watch('x');")).toBe(false);
  });

  it('leaves a value that is a name or an object', () => {
    expect(runs("if (IS_NODE) fs.watch('x');", { IS_NODE: 'globalThis.node' })).toBe(true);
    expect(runs("if (IS_NODE) fs.watch('x');", { IS_NODE: '{"a":1}' })).toBe(true);
  });

  it('replaces a shorthand property value, not its key', () => {
    const { program } = parseSync('input.js', 'run({ IS_NODE });');
    applyDefines(program, isNode);
    const property = { key: { name: 'IS_NODE' }, value: { type: 'Literal', value: false } };
    expect(program.body[0]).toMatchObject({
      expression: { arguments: [{ properties: [property] }] },
    });
  });

  it('gives a string to a computed require', () => {
    expect(uses('require(DRIVER);', {})).toEqual(['require(<expression>)']);
    expect(uses('require(DRIVER);', { DRIVER: '"node:fs"' })).not.toContain(
      'require(<expression>)',
    );
  });
});

it('replaces the names of a very long chain', () => {
  const { program } = parseSync('input.js', `run(${'IS_NODE + '.repeat(20_000)}IS_NODE);`);
  applyDefines(program, isNode);
  const [statement] = program.body;
  const call = statement?.type === 'ExpressionStatement' ? statement.expression : undefined;
  let term: Node | undefined = call?.type === 'CallExpression' ? call.arguments[0] : undefined;
  let replaced = 0;
  while (term?.type === 'BinaryExpression') {
    replaced += term.right.type === 'Literal' ? 1 : 0;
    term = term.left;
  }
  expect(replaced).toBe(20_000);
  expect(term).toMatchObject({ type: 'Literal', value: false });
});
