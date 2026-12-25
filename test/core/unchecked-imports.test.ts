import { describe, expect, it } from 'vite-plus/test';

import { uncheckedImports } from '@/core/unchecked-imports.ts';

describe('unchecked imports', () => {
  it('reports jsr: packages as unknown usages at their import', () => {
    const source = "import x from 'x';\nimport { join } from 'jsr:@std/path@^1/join';\n";
    const [usage, ...rest] = uncheckedImports('src/main.ts', source, [
      'jsr:@std/path@^1/join',
      'node:fs',
    ]);
    expect(rest).toEqual([]);
    expect(usage).toMatchObject({
      kind: 'dynamic',
      api: undefined,
      display: 'jsr:@std/path@^1/join',
      reason:
        'jsr:@std/path is not read, because edgefit does not read the Deno cache or the vendor directory',
      location: { file: 'src/main.ts', line: 2, column: 23 },
    });
  });

  it('locates an import map key where the code imports it, not where the word is used', () => {
    const source = "const path = 'a path';\nimport { join } from 'path';\n";
    const jsr = 'jsr:/@std/path@^1';
    const written = new Map([[jsr, 'path']]);
    const [usage] = uncheckedImports('src/main.ts', source, [jsr], [], [], written);
    expect(usage?.location).toEqual({ file: 'src/main.ts', line: 2, column: 23 });
  });

  it('reports a module from a URL as an unknown usage', () => {
    const url = 'https://esm.sh/x@1';
    const [usage, ...rest] = uncheckedImports('src/main.ts', `\nimport '${url}';\n`, [url]);
    expect(rest).toEqual([]);
    expect(usage).toMatchObject({
      kind: 'dynamic',
      display: url,
      reason: 'a module from a URL is not read, so what it uses is not checked',
      location: { line: 2 },
    });
  });

  it('ignores specifiers that are not jsr: packages or URLs', () => {
    expect(uncheckedImports('a.ts', '', ['npm:chalk', 'node:fs', 'jsr:unscoped'])).toEqual([]);
  });
});

describe('modules that are not installed', () => {
  it('reports a missing optional peer as an unknown usage', () => {
    const [usage] = uncheckedImports(
      'a.js',
      "import 'react/jsx-runtime';\n",
      [],
      ['react/jsx-runtime'],
    );
    expect(usage?.display).toBe('react/jsx-runtime');
    expect(usage?.kind).toBe('dynamic');
    expect(usage?.kind === 'dynamic' && usage.reason).toContain(
      'optional peer dependency react is not installed',
    );
  });
});
