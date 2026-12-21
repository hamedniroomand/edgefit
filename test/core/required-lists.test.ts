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
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-lists-'));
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
  return (found?.usages ?? []).map(usage => `${usage.kind} ${usage.display}`).sort();
}

const names = "module.exports = ['~pkg/a', '~pkg/b'];\n";
const load = "var names = require('./names.js');\nvar forEach = require('for-each');\n";
const known = ['api ~pkg/a', 'api ~pkg/b'];
const unknown = ['dynamic globalThis[<expression>]'];
const call = 'globalThis[name]()';

describe('a list that another module exports as module.exports', () => {
  it.each([
    ['for-each', `${load}forEach(names, function (name) {\n  ${call};\n});\n`],
    ['for-each with an arrow function', `${load}forEach(names, name => ${call});\n`],
    ['forEach', `${load}names.forEach(name => ${call});\n`],
    ['for...of', `${load}for (const name of names) {\n  ${call};\n}\n`],
    [
      'an index loop',
      `${load}for (var i = 0; i < names.length; i++) {\n  globalThis[names[i]]();\n}\n`,
    ],
    ['a require in the call', `require('./names.js').forEach(name => ${call});\n`],
  ])('gives each key of the list with %s', async (_name, index) => {
    expect(await usagesOfIndex({ 'src/index.js': index, 'src/names.js': names })).toEqual(known);
  });
});

describe('a list that another module exports in a way that is not read', () => {
  it.each([
    ['another write to module.exports', `${names}module.exports.extra = 1;\n`],
    ['a second module.exports', `${names}module.exports = ['~pkg/c'];\n`],
    ['an element that is not a string', "module.exports = ['~pkg/a', 1];\n"],
    ['a name in the list', "const a = '~pkg/a';\nmodule.exports = [a];\n"],
    ['a spread in the list', "module.exports = ['~pkg/a', ...more];\n"],
    ['a read of exports', `${names}exports.x = 1;\n`],
  ])('stays unknown for %s', async (_name, list) => {
    const index = `${load}forEach(names, name => ${call});\n`;
    expect(await usagesOfIndex({ 'src/index.js': index, 'src/names.js': list })).toEqual(unknown);
  });
});

describe('a list from another module that the file does not only walk', () => {
  it.each([
    [
      'a list that the file changes',
      `${load}names.push(other);\nforEach(names, name => ${call});\n`,
    ],
    [
      'a name of for-each that the file writes',
      `${load}forEach = other;\nforEach(names, name => ${call});\n`,
    ],
    [
      'a name of for-each that a function hides',
      `${load}function run(forEach) {\n  forEach(names, name => ${call});\n}\n`,
    ],
    ['another package', `${load.replace('for-each', 'each')}forEach(names, name => ${call});\n`],
    ['the list as the second argument', `${load}forEach(name => ${call}, names);\n`],
  ])('stays unknown for %s', async (_name, index) => {
    const files = {
      'src/index.js': index,
      'src/names.js': names,
      'node_modules/each/package.json': '{"name":"each","main":"index.js"}',
      'node_modules/each/index.js': 'module.exports = function each() {};\n',
    };
    expect(await usagesOfIndex(files)).toEqual(unknown);
  });
});

describe('a list that the file reads with for-each', () => {
  it.each([
    ['an import', "import forEach from 'for-each';\n"],
    ['a const', "const forEach = require('for-each');\n"],
  ])('gives each key of a list of the file with %s', async (_name, loader) => {
    const index = `${loader}const names = ['~pkg/a', '~pkg/b'];\nforEach(names, name => ${call});\n`;
    expect(await usagesOfIndex({ 'src/index.js': index })).toEqual(known);
  });
});
