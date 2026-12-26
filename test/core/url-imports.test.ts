import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

import { check, exitCodeOf } from '@/core/check.ts';
import type { CheckResult } from '@/core/check.ts';
import type { Finding, TargetKey } from '@/types.ts';

const url = 'https://example.com/mod.js';

function project(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-url-'));
  for (const [file, text] of Object.entries(files)) {
    writeFileSync(path.join(root, file), text);
  }
  return root;
}

async function run(files: Record<string, string>, target: TargetKey): Promise<CheckResult> {
  const config = { entry: 'main.ts', targets: [target] };
  const result = await check({ root: project(files), config });
  return result;
}

const findingsOf = (result: CheckResult): Finding[] =>
  result.reports.flatMap(report => report.findings);

/** The category and line of each finding about a URL, and the number of guarded ones. */
async function urlsOf(
  main: string,
  target: TargetKey,
  files: Record<string, string> = {},
): Promise<{ found: string[]; guarded: number }> {
  const result = await run({ 'main.ts': main, ...files }, target);
  const found = findingsOf(result)
    .filter(finding => finding.api.startsWith('http'))
    .map(finding => `${finding.category} ${finding.location.line}`);
  return { found, guarded: result.reports.flatMap(report => report.guarded).length };
}

const loads = {
  static: `import { join } from '${url}';\nexport default join;\n`,
  'side effect': `import '${url}';\n`,
  're-export': `export { join } from '${url}';\n`,
  'export all': `export * from '${url}';\n`,
  'dynamic at load': `await import('${url}');\n`,
  'dynamic in a handler': `export default { fetch: async () => import('${url}') };\n`,
  'try that rethrows': `try { await import('${url}'); } catch (error) { throw error; }\n`,
  'catch of a missing module code': `try { await import('${url}'); } catch (error: any) { if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error; }\n`,
  require: `export default require('${url}');\n`,
};

const caught = {
  'try that goes on': `try { await import('${url}'); } catch {}\n`,
  'rejection handler': `import('${url}').catch(() => null);\n`,
};

const absent = {
  'type import': `import type { T } from '${url}';\nexport const x: T = 1;\n`,
  'type specifier': `import { type T } from '${url}';\nexport const x: T = 1;\n`,
  'type export': `export type { T } from '${url}';\n`,
  'other runtime': `if (typeof Deno !== 'undefined') await import('${url}');\n`,
};

describe('a module from a URL', () => {
  it.each(Object.entries(loads))('is an error on workerd: %s', async (_name, code) => {
    expect((await urlsOf(code, 'workerd')).found).toEqual(['unsupported 1']);
  });

  it.each(Object.entries(caught))('is guarded on workerd: %s', async (_name, code) => {
    expect(await urlsOf(code, 'workerd')).toEqual({ found: [], guarded: 1 });
  });

  it.each(Object.entries(absent))('gives nothing on workerd: %s', async (_name, code) => {
    expect((await urlsOf(code, 'workerd')).found).toEqual([]);
  });

  it.each(['workerd', 'bun', 'vercel-edge'] as const)('fails to load on %s', async target => {
    expect((await urlsOf(loads.static, target)).found).toEqual(['unsupported 1']);
  });

  it.each(['deno', 'netlify-edge', 'deno-deploy'] as const)('is unknown on %s', async target => {
    expect((await urlsOf(loads.static, target)).found).toEqual(['unknown 1']);
  });

  it('says what happens and what to do', async () => {
    const [stops] = findingsOf(await run({ 'main.ts': loads.static }, 'workerd'));
    const [rejects] = findingsOf(await run({ 'main.ts': loads['dynamic at load'] }, 'workerd'));

    expect(stops?.message).toBe(
      `${url} is a module from a URL, which does not load on Cloudflare Workers: the code does not start ("No such module")`,
    );
    expect(stops?.suggestion?.text).toBe(
      'Install the package from npm, or copy the file into the project and import it by its path.',
    );
    expect(rejects?.message).toContain('the `import()` fails');
  });

  it('sets the exit code of the check', async () => {
    expect(exitCodeOf(await run({ 'main.ts': loads.static }, 'workerd'))).toBe(1);
    expect(exitCodeOf(await run({ 'main.ts': caught['try that goes on'] }, 'workerd'))).toBe(0);
    expect(exitCodeOf(await run({ 'main.ts': loads.static }, 'deno'))).toBe(0);
  });
});

describe('a module from a URL that the config changes', () => {
  const wrangler = (rest: string): Record<string, string> => ({
    'wrangler.toml': `name = "t"\nmain = "main.ts"\ncompatibility_date = "2026-07-01"\n${rest}`,
  });

  it('is located where the code writes the key of an import map', async () => {
    const files = { 'deno.json': `{"imports":{"std-path":"${url}"}}` };
    const main = `const name = 'std-path';\nimport { join } from 'std-path';\nexport default join;\n`;

    expect((await urlsOf(main, 'workerd', files)).found).toEqual(['unsupported 2']);
  });

  it('gives nothing when an alias of wrangler replaces the URL', async () => {
    const files = {
      ...wrangler(`[alias]\n"${url}" = "./shim.js"\n`),
      'shim.js': 'export const join = 1;\n',
    };

    expect((await urlsOf(loads.static, 'workerd', files)).found).toEqual([]);
  });

  it('gives nothing in a branch that NODE_ENV or define removes', async () => {
    const files = wrangler('[define]\n"IS_NODE" = "false"\n');
    const main = `if (process.env.NODE_ENV !== 'production') await import('${url}');\nif (IS_NODE) require('${url}');\n`;

    expect((await urlsOf(main, 'workerd', files)).found).toEqual([]);
  });
});

describe('a next.config file on vercel-edge', () => {
  const list = "['https://example.com/']";

  it.each([
    `module.exports = { experimental: { urlImports: ${list} } };`,
    `const experimental = { 'urlImports': ${list} };\nmodule.exports = withPlugin({ experimental });`,
    `const config = { experimental: {} };\nconfig.experimental.urlImports = ${list};\nmodule.exports = config;`,
  ])('keeps a URL unknown with %s', async config => {
    const files = { 'next.config.js': config };
    expect((await urlsOf(loads.static, 'vercel-edge', files)).found).toEqual(['unknown 1']);
  });

  it.each([
    `// urlImports: ${list}\nmodule.exports = {};`,
    `module.exports = { env: { NOTE: 'no urlImports' } };`,
    'module.exports = {',
  ])('does not change the error with %s', async config => {
    const files = { 'next.config.js': config };
    expect((await urlsOf(loads.static, 'vercel-edge', files)).found).toEqual(['unsupported 1']);
  });
});

describe('an import of a URL that the compiler removes or keeps', () => {
  const verbatim = { 'tsconfig.json': '{"compilerOptions":{"verbatimModuleSyntax":true}}' };

  it('gives nothing for a value import that is only a type', async () => {
    const main = `import { T } from '${url}';\nexport const x: T = 1;\n`;

    expect((await urlsOf(main, 'workerd')).found).toEqual([]);
  });

  it('is not silent for a line that verbatimModuleSyntax keeps', async () => {
    const main = `import { type T } from '${url}';\nexport const x: T = 1;\n`;

    expect((await urlsOf(main, 'workerd', verbatim)).found).toEqual(['unknown 1']);
  });
});
