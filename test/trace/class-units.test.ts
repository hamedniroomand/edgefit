import { describe, expect, it } from 'vite-plus/test';

import { libOf, loadedOf } from './cjs-lib.ts';
import { entry, lib, reached } from './reached.ts';

const run = "run() {\n    return fs.watch('.');\n  }";
const used = 'exports.used = function () {};\nexports.A = A;\n';

/** The API usages that an ES module keeps when the entry uses only its export `name`. */
function moduleOf(code: string, name: string): string[] | undefined {
  return reached({
    'index.js': entry(`import { ${name} } from './lib.js';\n${name}();`, { './lib.js': 'lib.js' }),
    'lib.js': lib(code),
  })['lib.js'];
}

describe('a class with static parts', () => {
  it.each([
    ['a static block', 'static {\n    is.A = (value) => #data in value;\n  }'],
    ['a static field', 'static open = 1;'],
    ['a static field and a block', 'static open = 1;\n  static {\n    is.A = () => 1;\n  }'],
  ])('waits to be used with %s', (_, part) => {
    const code = `const is = {};\nclass A {\n  #data;\n  ${part}\n  ${run}\n}\n`;
    expect(libOf(`${code}${used}`)).toEqual([]);
    expect(libOf(`${code}${used}`, 'A')).toEqual(['node:fs.watch']);
    expect(moduleOf(`${code}export { A };\nexport function other() {}`, 'other')).toEqual([]);
    expect(moduleOf(`${code}export { A };\nexport function other() {}`, 'A')).toEqual([
      'node:fs.watch',
    ]);
  });

  it('waits to be used as the default export', () => {
    const code = `export default class {\n  static open = 1;\n  ${run}\n}\nexport function other() {}`;
    expect(moduleOf(code, 'other')).toEqual([]);
    expect(moduleOf(code.replace('class {', 'class A {'), 'other')).toEqual([]);
    const all = reached({
      'index.js': entry("import A from './lib.js';\nnew A();", { './lib.js': 'lib.js' }),
      'lib.js': lib(code),
    });
    expect(all['lib.js']).toEqual(['node:fs.watch']);
  });

  it.each([
    ['a static field', "static open = fs.watch('.');"],
    ['a static block', "static {\n    fs.watch('.');\n  }"],
    ['a function that a static block stores', "static {\n    is.A = () => fs.watch('.');\n  }"],
  ])('runs %s when the module loads', (_, part) => {
    const code = `const is = {};\nclass A {\n  ${part}\n  stop() {\n    return fs.watchFile('.');\n  }\n}\n`;
    expect(loadedOf(`${code}${used}`)).toEqual(['node:fs.watch']);
  });
});

describe('a static part that uses the class', () => {
  it.each([
    ['this', 'static one = this.make();'],
    ['this in an arrow', 'static make = () => this;'],
    ['super', 'static one = super.make();'],
    ['its own name', 'static {\n    is.one = new A();\n  }'],
  ])('counts in full when a static part uses %s', (_, part) => {
    const code = `const is = {};\nclass B {}\nclass A extends B {\n  ${part}\n  ${run}\n}\n`;
    expect(loadedOf(`${code}${used}`)).toEqual(['node:fs.watch']);
  });

  it('keeps the exports that the parent class reads from this', () => {
    const code = `exports.Base = class { ${run} };\nclass A extends this.Base {\n  static open = 1;\n}\n${used}`;
    expect(libOf(code)).toEqual([]);
    expect(libOf(code, 'A')).toEqual(['node:fs.watch']);
  });
});
