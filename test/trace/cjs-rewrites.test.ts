import { describe, expect, it } from 'vite-plus/test';

import { entry, reached } from './reached.ts';

const fs = "const fs = require('node:fs');\n";
const functions =
  "function a() {\n  return fs.watch('.');\n}\nfunction b() {\n  return fs.watchFile('.');\n}\n";
const spare = "exports.spare = function () {\n  return fs.stat('.');\n};\n";

/** The API usages that `lib.js` keeps when an ES module imports only its export `Y`. */
function keptFor(code: string): string[] | undefined {
  return reached({
    'index.js': entry("import { Y } from './lib.js';\nconsole.log(Y);", { './lib.js': 'lib.js' }),
    'lib.js': { code: `${fs}${functions}${code}exports.Y = 1;\n${spare}` },
  })['lib.js'];
}

describe('a CommonJS export that the module writes twice', () => {
  it.each([
    ['another local name', 'exports.X = a;\nexports.X();\nexports.X = b;\n'],
    [
      'a function after a local name',
      'exports.X = a;\nexports.X();\nexports.X = function () {};\n',
    ],
    ['a local name after a function', 'exports.X = function () {};\nexports.X = b;\n'],
    [
      'a local alias after a local name',
      'exports.X = a;\nexports.X();\nconst c = exports.X = function () {};\n',
    ],
  ])('counts the module in full for %s', (_, code) => {
    // A load-time read between the writes can reach the first value, which the last one replaces.
    expect(keptFor(code)).toEqual(['node:fs.watch', 'node:fs.watchFile', 'node:fs.stat']);
  });

  it('keeps reading by export for the same local name written again', () => {
    expect(keptFor('exports.X = a;\nexports.X = a;\n')).toEqual([]);
  });

  it('keeps each inline function, which files under the export name', () => {
    const code =
      "exports.X = function () {\n  return fs.watch('.');\n};\nexports.X();\nexports.X = function () {\n  return fs.watchFile('.');\n};\n";
    expect(keptFor(code)).toEqual(['node:fs.watch', 'node:fs.watchFile']);
  });
});
