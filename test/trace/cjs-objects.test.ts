import { describe, expect, it } from 'vite-plus/test';

import { fs } from './cjs-lib.ts';
import { entry, reached } from './reached.ts';

const imports = { 'require-call:./dep.js': 'dep.js' };
const depCode = `${fs}exports.a = function () {\n  return fs.watch('.');\n};\nexports.b = function () {\n  return fs.watchFile('.');\n};\nfs.stat('.');`;

/** The API usages that `dep.js` keeps when the entry uses only the export `name` of `lib.js`. */
function depOf(code: string, name: string): string[] | undefined {
  return reached({
    'index.js': entry(`import { ${name} } from './lib.js';\n${name}();`, { './lib.js': 'lib.js' }),
    'lib.js': { code: `${code}\nexports.other = function () {};`, imports },
    'dep.js': { code: depCode },
  })['dep.js'];
}

const all = ['node:fs.watch', 'node:fs.watchFile', 'node:fs.stat'];

describe('const x = require(…).member', () => {
  const code = "const a = require('./dep.js').a;\nexports.used = function () {\n  return a();\n};";

  it('asks the module for that member only, once the name is used', () => {
    expect(depOf(code, 'used')).toEqual(['node:fs.watch', 'node:fs.stat']);
  });

  it('only loads the module when nothing uses the name', () => {
    expect(depOf(code, 'other')).toEqual(['node:fs.stat']);
  });
});

describe('an object whose values are require calls', () => {
  it.each([
    [
      'in a const',
      "const map = { dep: require('./dep.js'), n: 1 };\nexports.used = function () {\n  return map;\n};",
    ],
    ['in an export', "exports.used = { dep: require('./dep.js') };"],
  ])('asks for the modules once the object is used: %s', (_, code) => {
    expect(depOf(code, 'used')).toEqual(all);
    expect(depOf(code, 'other')).toEqual(['node:fs.stat']);
  });

  it('asks for the member that a value reads', () => {
    const code = "exports.used = { a: require('./dep.js').a };";
    expect(depOf(code, 'used')).toEqual(['node:fs.watch', 'node:fs.stat']);
  });

  it('asks for the modules when code that runs at load reads the object', () => {
    const code = "const map = { dep: require('./dep.js') };\nObject.keys(map);";
    expect(depOf(code, 'other')).toEqual(all);
  });

  it('asks for the modules when another value of the object runs at load', () => {
    const code = "const map = { dep: require('./dep.js'), x: make() };\nfunction make() {}";
    expect(depOf(code, 'other')).toEqual(all);
  });
});
