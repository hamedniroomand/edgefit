import { describe, expect, it } from 'vite-plus/test';

import { entry, reached } from './reached.ts';

const fs = "const fs = require('node:fs');\n";

/** The API usages that `lib.js` keeps when an ES module imports only `name` from it and calls it. */
function keptFor(code: string, name = 'f'): string[] | undefined {
  return reached({
    'index.js': entry(`import { ${name} } from './lib.js';\n${name}();`, { './lib.js': 'lib.js' }),
    'lib.js': { code: `${fs}${code}` },
  })['lib.js'];
}

/** The API usages that `lib.js` keeps when a CommonJS entry calls its export `name` as a method. */
function calledOf(code: string, name: string): string[] | undefined {
  return reached({
    'index.js': {
      code: `const lib = require('./lib.js');\nlib.${name}();`,
      imports: { 'require-call:./lib.js': 'lib.js' },
    },
    'lib.js': { code: `${fs}${code}` },
  })['lib.js'];
}

const methods =
  "f() {\n    return fs.watch('.');\n  },\n  g() {\n    return fs.watchFile('.');\n  },\n";

describe('module.exports = { … } with a value that is not a name, a require or a function', () => {
  it.each([
    ['a call of Symbol', "k: Symbol('k'),\n"],
    ['a frozen array', "safe: Object.freeze(['GET', 'HEAD']),\n"],
    ['a literal', 'n: 1,\n'],
    ['a call of a local function', 'd: make(1),\n'],
    ['a key named module', "module: Symbol('m'),\n"],
    ['a key named exports', "exports: Symbol('e'),\n"],
  ])('reads the module by export for %s', (_, value) => {
    const code = `const a = 1;\nfunction make() {}\nmodule.exports = {\n  a,\n  ${value}  ${methods}};\n`;
    expect(keptFor(code)).toEqual(['node:fs.watch']);
  });

  it('counts the value when the module loads', () => {
    const code = `module.exports = {\n  s: fs.statSync('.'),\n  ${methods}};\n`;
    expect(keptFor(code)).toEqual(['node:fs.statSync', 'node:fs.watch']);
  });

  it('counts a this read of a function in the value as a read of the exports', () => {
    const code = `function wrap(fn) {\n  return fn;\n}\nmodule.exports = {\n  a: wrap(function () {\n    return this.f();\n  }),\n  ${methods}};\n`;
    expect(calledOf(code, 'a')).toEqual(['node:fs.watch']);
  });

  it.each([
    ['__proto__', '__proto__: base,\n'],
    ['__esModule', '__esModule: true,\n'],
    ['a value that holds exports', 'self: exports,\n'],
    ['a value that reads module', 'id: module.id,\n'],
  ])('counts the module in full for %s', (_, value) => {
    const code = `module.exports = {\n  ${value}  ${methods}};\n`;
    expect(keptFor(code)).toEqual(['node:fs.watch', 'node:fs.watchFile']);
  });
});

describe('exports.name = a value that holds a function', () => {
  it('counts a this read of the function as a read of the exports', () => {
    const code =
      "function wrap(fn) {\n  return fn;\n}\nexports.a = wrap(function () {\n  return this.b();\n});\nexports.b = function () {\n  return fs.watch('.');\n};\nexports.c = function () {\n  return fs.watchFile('.');\n};\n";
    expect(calledOf(code, 'a')).toEqual(['node:fs.watch']);
  });
});
