import { describe, expect, it } from 'vite-plus/test';

import { libOf, loadedOf } from './cjs-lib.ts';

const make = "function make(run) {\n  return () => run(fs.watch('.'));\n}\n";
const used = 'exports.used = function () {};\n';

describe('an export that a function of the module makes', () => {
  it.each([
    ['a function', make],
    ['an arrow function', "const make = run => () => run(fs.watch('.'));\n"],
    [
      'a function expression',
      "const make = function (run) {\n  return () => run(fs.watch('.'));\n};\n",
    ],
  ])('waits to be used when %s only returns a function', (_, code) => {
    const body = `${code}${used}function run() {}\nexports.open = make(run);`;
    expect(libOf(body)).toEqual([]);
    expect(libOf(body, 'open')).toEqual(['node:fs.watch']);
  });

  it('waits with the functions that it gets', () => {
    const body = `function make(run) {\n  return () => run();\n}\n${used}exports.open = make(() => fs.watch('.'));`;
    expect(libOf(body)).toEqual([]);
    expect(libOf(body, 'open')).toEqual(['node:fs.watch']);
  });

  it('counts with another export that reads it', () => {
    const body = `${make}exports.open = make(1);\nexports.used = function () {\n  return exports.open();\n};`;
    expect(libOf(body)).toEqual(['node:fs.watch']);
  });
});

describe('an export that a call computes', () => {
  it.each([
    [
      'the function runs code',
      "function make() {\n  fs.watch('.');\n  return () => 1;\n}\nexports.open = make();",
    ],
    [
      'the function gives another value',
      "function make() {\n  return fs.watch('.');\n}\nexports.open = make();",
    ],
    [
      'a parameter has a default',
      "function make(a = fs.watch('.')) {\n  return () => a;\n}\nexports.open = make();",
    ],
    [
      'the function is async',
      "async function make() {\n  return () => fs.watch('.');\n}\nexports.open = make();",
    ],
    [
      'the function is a generator',
      "function* make() {\n  return () => fs.watch('.');\n}\nexports.open = make();",
    ],
    [
      'an argument runs code',
      "function make(a) {\n  return () => a;\n}\nexports.open = make(fs.watch('.'));",
    ],
    ['an argument is spread', `${make}exports.open = make(...[]);`],
    ['the name is set again', `${make}make = run => run();\nexports.open = make(1);`],
    [
      'the function is not known',
      "const { make } = globalThis;\nexports.open = make(() => fs.watch('.'));",
    ],
    ['the result is called', `${make}exports.open = make(1)();`],
    ['code reads the export', `${make}exports.open = make(1);\nexports.open();`],
  ])('runs when the module loads when %s', (_, code) => {
    expect(loadedOf(`${used}${code}`)).toEqual(['node:fs.watch']);
  });
});
