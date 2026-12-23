import { describe, expect, it } from 'vite-plus/test';

import { extractModule } from '@/extract/index.ts';

import { fs, libOf, loadedOf } from './cjs-lib.ts';
import { entry, reached } from './reached.ts';
import type { Source } from './reached.ts';

const watcher = "class Watcher {\n  run() {\n    return fs.watch('.');\n  }\n}\n";
const used = 'exports.used = function () {};\nexports.Watcher = Watcher;\n';

describe('a statement that only adds to a class or a function when the module loads', () => {
  it.each([
    ['a write of an empty map', 'Watcher.registry = new Map();'],
    [
      'a write of a map of members and functions',
      'Watcher.registry = new Map([...Base.registry, ["a", v => v]]);\nclass Base {}',
    ],
    ['a write of a name', 'Watcher.other = used;\nfunction used() {}'],
    ['a write of a prototype method', 'Watcher.prototype.stop = function () {};'],
    ['a write of a value that is computed', 'Watcher.id = Symbol("id");'],
    ['a call with the prototype', 'extend(Watcher.prototype, ["a"]);\nfunction extend() {}'],
    [
      'Object.defineProperty on the prototype',
      'Object.defineProperty(Watcher.prototype, "a", { value: 1 });',
    ],
    [
      'Object.defineProperties on the class',
      'Object.defineProperties(Watcher, { a: { value: 1 } });',
    ],
    ['Object.defineProperty on the class', 'Object.defineProperty(Watcher, "a", { value: 1 });'],
    ['a chain of writes', 'Watcher.OPEN = Watcher.prototype.OPEN = 1;'],
    [
      'a chain of writes of a value that is computed',
      'Watcher.OPEN = Watcher.prototype.OPEN = Symbol("open");',
    ],
  ])('is no use of the class: %s', (_, code) => {
    expect(libOf(`${watcher}${used}${code}`)).toEqual([]);
    expect(libOf(`${watcher}${used}${code}`, 'Watcher')).toEqual(['node:fs.watch']);
  });

  it('is a use of the other class in a chain', () => {
    const code = `${watcher}class A {}\nA.x = Watcher.x = 1;\n${used}`;
    expect(libOf(code)).toEqual(['node:fs.watch']);
  });

  it('counts what a write adds once the class is used', () => {
    const code = `class A {}\nA.prototype.run = function () {\n  return fs.watch('.');\n};\nexports.A = A;\n${'exports.used = function () {};'}`;
    expect(libOf(code)).toEqual([]);
    expect(libOf(code, 'A')).toEqual(['node:fs.watch']);
  });

  it('counts the class whose prototype is mixed in once the target is used', () => {
    const code = `${watcher}class A {}\nmixin(A.prototype, Watcher.prototype);\nfunction mixin() {}\nexports.A = A;\nexports.used = function () {};`;
    expect(libOf(code)).toEqual([]);
    expect(libOf(code, 'A')).toEqual(['node:fs.watch']);
  });
});

describe('a statement that adds to a class and runs code when the module loads', () => {
  it.each([
    ['the value of a write', "A.data = fs.watch('.');"],
    [
      'a function that the value calls',
      "A.data = make();\nfunction make() {\n  return fs.watch('.');\n}",
    ],
    [
      'the function that gets the prototype',
      "setup(A.prototype);\nfunction setup() {\n  return fs.watch('.');\n}",
    ],
    ['a descriptor of the class', "Object.defineProperties(A, fs.watch('.'));"],
    ['the end of a chain of writes', "A.a = A.prototype.a = fs.watch('.');"],
    ['another argument of the call', "Object.assign(A.prototype, fs.watch('.'));"],
    ['a method that the statement calls', "A.run();\nA.run = function () {\n  fs.watch('.');\n};"],
  ])('counts %s', (_, code) => {
    expect(loadedOf(`class A {}\nexports.A = A;\n${code}`)).toEqual(['node:fs.watch']);
  });

  it.each([
    ['a static setter', "static set data(value) {\n    fs.watch('.');\n  }", 'A.data = 1;'],
    [
      'a setter in a chain',
      "set data(value) {\n    fs.watch('.');\n  }",
      'A.other = A.prototype.data = 1;',
    ],
    ['a setter', "set data(value) {\n    fs.watch('.');\n  }", 'A.prototype.data = 1;'],
    [
      'a setter in a descriptor',
      "stop() {\n    fs.watch('.');\n  }",
      "Object.defineProperty(A, 'data', { set: A.prototype.stop });\nA.data = 1;",
    ],
  ])('counts %s that a write runs', (_, member, code) => {
    expect(loadedOf(`class A {\n  ${member}\n}\nexports.A = A;\n${code}`)).toEqual([
      'node:fs.watch',
    ]);
  });
});

describe('a write of a member that a getter gives', () => {
  const body = "return fs.watch('.');";
  it.each([
    ['a class', `class B {\n  static get x() {\n    ${body}\n  }\n}\nA.x = B.x;`],
    [
      'a class it inherits from',
      `class C {\n  static get x() {\n    ${body}\n  }\n}\nclass B extends C {}\nA.x = B.x;`,
    ],
    ['an object', `const b = {\n  get x() {\n    ${body}\n  },\n};\nA.x = b.x;`],
    [
      'another name of the class',
      `class C {\n  static get x() {\n    ${body}\n  }\n}\nconst B = C;\nA.x = B.x;`,
    ],
    [
      'a member in a list',
      `class B {\n  static get x() {\n    ${body}\n  }\n}\nA.x = new Map([...B.x]);`,
    ],
    [
      'a descriptor',
      `class B {}\nObject.defineProperty(B, 'x', { get: () => {\n    ${body}\n  } });\nA.x = B.x;`,
    ],
  ])('runs the getter of %s when the module loads', (_, code) => {
    expect(loadedOf(`class A {}\nexports.A = A;\n${code}`)).toEqual(['node:fs.watch']);
  });
});

describe('a write into a class that inherits a setter', () => {
  it('runs the setter when the module loads', () => {
    const code =
      "class B {\n  static set data(value) {\n    fs.watch('.');\n  }\n}\nclass A extends B {}\nexports.A = A;\nA.data = 1;";
    expect(loadedOf(code)).toEqual(['node:fs.watch']);
  });
});

describe('a write of a name into a class', () => {
  it('runs when the module loads when the name can be a global that is missing', () => {
    const { shape } = extractModule('lib.js', 'class A {}\nA.doc = document;\nA.self = A;', {
      globals: new Set(),
      shape: true,
      nodeEnv: 'production',
    });
    expect(shape?.units.map(unit => unit.name)).toEqual(['A', undefined, 'A']);
  });
});

describe('a write into a name that a require gives', () => {
  it('counts what the write asks of the module', () => {
    const dep: Source = {
      code: `${fs}class Dep {\n  run() {\n    return fs.watch('.');\n  }\n}\nmodule.exports = Dep;`,
    };
    const found = reached({
      'index.js': entry("import './lib.js';", { './lib.js': 'lib.js' }),
      'lib.js': {
        code: "const Dep = require('./dep.js');\nDep.extra = 1;",
        imports: { 'require-call:./dep.js': 'dep.js' },
      },
      'dep.js': dep,
    });
    expect(found['dep.js']).toEqual(['node:fs.watch']);
  });
});
