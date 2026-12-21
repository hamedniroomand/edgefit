import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

import { extractScripts } from '@/core/scripts.ts';
import { resolveGraph } from '@/resolve/graph.ts';

const forEachPackage = {
  'node_modules/for-each/package.json': '{"name":"for-each","main":"index.js"}',
  'node_modules/for-each/index.js': 'module.exports = function forEach(list, fn) {};\n',
};

async function usagesOfIndex(files: Record<string, string>): Promise<string[]> {
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-present-'));
  for (const [name, text] of Object.entries({ ...forEachPackage, ...files })) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), text);
  }
  const graph = await resolveGraph({
    root,
    entries: ['src/index.js'],
    conditions: [],
    platform: 'node',
    nodeEnv: undefined,
  });
  const scripts = extractScripts(graph, root, new Set(['globalThis']), {
    trace: true,
    nodeEnv: undefined,
  });
  const found = scripts.find(({ file }) => file === 'src/index.js')?.found;
  return (found?.usages ?? [])
    .map(usage => `${usage.kind} ${usage.display}${usage.guarded === true ? ' guarded' : ''}`)
    .sort();
}

const names = "module.exports = ['~pkg/a', '~pkg/b'];\n";
const global = "var g = typeof globalThis === 'undefined' ? global : globalThis;\n";
const kept = 'out[out.length] = names[i];';

/** The shape of the package `available-typed-arrays`, with each part that a case can change. */
function filter({
  head = `var names = require('./names.js');\n${global}`,
  name = 'available',
  start = 'var out = [];',
  loop = 'for (var i = 0; i < names.length; i++)',
  test = "typeof g[names[i]] === 'function'",
  keep = kept,
  end = 'return out;',
} = {}): string {
  return `${head}module.exports = function ${name}() {\n  ${start}\n  ${loop} {\n    if (${test}) {\n      ${keep}\n    }\n  }\n  ${end}\n};\n`;
}

const load = `var forEach = require('for-each');\nvar available = require('./available.js');\n${global}`;
const make = 'new g[name]()';
const guarded = ['api ~pkg/a guarded', 'api ~pkg/b guarded'];
const unknown = ['dynamic globalThis[<expression>]'];

async function usagesWith(index: string, available = filter()): Promise<string[]> {
  const files = { 'src/index.js': index, 'src/available.js': available, 'src/names.js': names };
  const usages = await usagesOfIndex(files);
  return usages;
}

describe('a list that a function of another module filters by presence', () => {
  it.each([
    [
      'for-each',
      `${load}var list = available();\nforEach(list, function (name) {\n  ${make};\n});\n`,
    ],
    ['forEach', `${load}available().forEach(name => ${make});\n`],
    ['for...of', `${load}for (const name of available()) {\n  ${make};\n}\n`],
    [
      'an index loop',
      `${load}var list = available();\nfor (var i = 0; i < list.length; i++) {\n  new g[list[i]]();\n}\n`,
    ],
    ['a read that is not called', `${load}forEach(available(), name => g[name]);\n`],
    ['a require in the call', `${global}require('./available.js')().forEach(name => ${make});\n`],
  ])('gives each key of the list, guarded, with %s', async (_name, index) => {
    expect(await usagesWith(index)).toEqual(guarded);
  });

  it.each([
    ['out.push', { keep: 'out.push(names[i]);' }],
    ['++i', { loop: 'for (var i = 0; i < names.length; ++i)' }],
    ['i += 1', { loop: 'for (let i = 0; i < names.length; i += 1)' }],
    ['globalThis', { test: "typeof globalThis[names[i]] === 'function'" }],
    ['==', { test: "typeof g[names[i]] == 'function'" }],
  ])('reads the filter with %s', async (_name, parts) => {
    const index = `${load}available().forEach(name => ${make});\n`;
    expect(await usagesWith(index, filter(parts))).toEqual(guarded);
  });

  it('keeps a key that is called in place, as an `in` test does', async () => {
    const index = `${load}available().forEach(name => g[name]());\n`;
    expect(await usagesWith(index)).toEqual(['api ~pkg/a', 'api ~pkg/b']);
  });

  it('keeps a key that the callback writes', async () => {
    const index = `${load}available().forEach(name => {\n  if (!name) name = '~pkg/c';\n  ${make};\n});\n`;
    expect(await usagesWith(index)).toEqual(['api ~pkg/a', 'api ~pkg/b', 'api ~pkg/c']);
  });

  it('keeps the keys of the list of the module itself', async () => {
    const index = `${load}require('./names.js').forEach(name => ${make});\n`;
    expect(await usagesWith(index)).toEqual(['api ~pkg/a', 'api ~pkg/b']);
  });
});

describe('a function of another module that is not read as a presence filter', () => {
  it.each([
    ['a test of another type', { test: "typeof g[names[i]] === 'object'" }],
    ['a test that is not typeof', { test: 'g[names[i]]' }],
    ['a test of an object that is not global', { test: "typeof names[names[i]] === 'function'" }],
    ['another value kept', { keep: "out[out.length] = '~pkg/c';" }],
    ['another element kept', { keep: 'out[out.length] = names[i + 1];' }],
    ['a list that is not empty first', { start: "var out = ['~pkg/c'];" }],
    ['a loop over another list', { loop: 'for (var i = 0; i < out.length; i++)' }],
    ['a loop that starts later', { loop: 'for (var i = 1; i < names.length; i++)' }],
    ['another statement', { end: 'out.reverse();\n  return out;' }],
    ['another value returned', { end: 'return names;' }],
    ['a function that hides the list', { name: 'names' }],
    ['a list that the module changes', { head: `${filter().split('module')[0]}change(names);\n` }],
    ['a list of the module itself', { head: `var names = ['~pkg/a', '~pkg/b'];\n${global}` }],
    [
      'a global object that is a local',
      { head: "var names = require('./names.js');\nvar g = {};\n" },
    ],
  ])('stays unknown for %s', async (_name, parts) => {
    const index = `${load}available().forEach(name => ${make});\n`;
    expect(await usagesWith(index, filter(parts))).toEqual(unknown);
  });

  it.each([
    ['a parameter', filter().replace('available()', 'available(names)')],
    [
      'an else branch',
      filter().replace('    }\n  }', '    } else {\n      out.length = 0;\n    }\n  }'),
    ],
    ['a second module.exports', `${filter()}module.exports.extra = 1;\n`],
  ])('stays unknown for %s', async (_name, available) => {
    const index = `${load}available().forEach(name => ${make});\n`;
    expect(await usagesWith(index, available)).toEqual(unknown);
  });

  it('stays unknown for a call with arguments', async () => {
    const index = `${load}available(1).forEach(name => ${make});\n`;
    expect(await usagesWith(index)).toEqual(unknown);
  });

  it('stays unknown for a list that the file changes', async () => {
    const index = `${load}var list = available();\nlist.push(x);\nforEach(list, name => ${make});\n`;
    expect(await usagesWith(index)).toEqual(unknown);
  });
});
