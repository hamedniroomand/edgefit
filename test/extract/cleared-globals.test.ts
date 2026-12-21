import { describe, expect, it } from 'vite-plus/test';

import { globalsOf, usagesOf } from '~/helpers.ts';

const globals = new Set(['fetch', 'Deno', 'globalThis', 'self']);
const usages = (source: string): string[] => usagesOf(source, 'src/input.ts', globals);
const conditions = (source: string): string[] => globalsOf(source, globals);
const store = 'globalThis.fetch ??= globalThis.Deno.cwd();';

describe('a write to a global before a check of it', () => {
  it.each([
    ['undefined', 'globalThis.fetch = undefined;\n'],
    ['null', 'globalThis.fetch = null;\n'],
    ['a name that is not a function of the file', 'globalThis.fetch = load();\n'],
    ['a write through self', 'self.fetch = undefined;\n'],
    ['a write in an earlier function', 'function reset() {\n  globalThis.fetch = undefined;\n}\n'],
  ])('ends the guard of a polyfill store after %s', (_, write) => {
    expect(usages(`${write}${store}`)).toContain('api Deno.cwd');
  });

  it.each([
    ['??', 'globalThis.fetch ?? globalThis.Deno.cwd();'],
    ['||', 'globalThis.fetch || globalThis.Deno.cwd();'],
    ['if (!x)', 'if (!globalThis.fetch) globalThis.Deno.cwd();'],
  ])('ends the check that the global is missing for %s', (_, check) => {
    expect(conditions(`globalThis.fetch = null;\n${check}`)).toContain('Deno.cwd');
  });

  it('ends the check in the else of a test of the global', () => {
    const source =
      'globalThis.fetch = null;\nif (globalThis.fetch) {\n} else {\n  globalThis.Deno.cwd();\n}';
    expect(conditions(source)).toContain('Deno.cwd');
  });

  it('ends a failed check that needs the global', () => {
    const check =
      'if (globalThis.fetch && globalThis.Deno) {\n} else {\n  globalThis.Deno.cwd();\n}';
    expect(usages(check)).toContain('api Deno.cwd [unless fetch, global fetch, Deno, deno]');
    expect(usages(`globalThis.fetch = null;\n${check}`)).toContain('api Deno.cwd');
  });
});

describe('a write to a global that keeps a check of it', () => {
  it.each([
    ['a function', 'globalThis.fetch = function () {};\n'],
    ['an arrow', 'globalThis.fetch = () => {};\n'],
    ['a function of the file', 'function myFetch() {}\nglobalThis.fetch = myFetch;\n'],
    ['an object', 'globalThis.fetch = {};\n'],
    ['a truthy literal', 'globalThis.fetch = 1;\n'],
    ['false', 'globalThis.fetch = false;\n'],
    ['an empty string', "globalThis.fetch = '';\n"],
    ['an earlier polyfill store', 'globalThis.fetch ??= other;\n'],
  ])('keeps the guard of a polyfill store after %s', (_, write) => {
    expect(usages(`${write}${store}`)).toContain('api Deno.cwd [polyfill fetch]');
  });

  it('keeps the guard when the write comes after the store', () => {
    expect(usages(`${store}\nglobalThis.fetch = undefined;`)).toContain(
      'api Deno.cwd [polyfill fetch]',
    );
  });

  it('keeps the check that another global is missing', () => {
    expect(
      conditions('globalThis.other = null;\nglobalThis.fetch ?? globalThis.Deno.cwd();'),
    ).toContain('Deno.cwd [no fetch]');
  });

  it('keeps the check that the global is there', () => {
    expect(
      conditions('globalThis.fetch = null;\nif (globalThis.fetch) globalThis.Deno.cwd();'),
    ).toContain('Deno.cwd [has fetch]');
  });
});
