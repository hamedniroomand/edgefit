import { describe, expect, it } from 'vite-plus/test';

import { keysOf, tls } from './option-keys-helper.ts';

const object = "const options = { ALPNProtocols: ['h2'] };\n";
const call = 'tls.connect(options);';
const change = 'o.ALPNProtocols = undefined;\n';

describe('a change through a name after it got a new value', () => {
  it.each([
    ['a new object', `let o = options;\no = {};\n${change}`],
    ['another name', `const other = {};\nlet o = options;\no = other;\n${change}`],
    ['a change in a branch', `let o = options;\no = {};\nif (c) {\n  ${change}}\n`],
    ['a change in a loop', `let o = options;\no = {};\nwhile (c) {\n  ${change}}\n`],
    ['a let with no value', `let o;\no = {};\n${change}`],
    ['an exported let', `export let o = options;\no = {};\n${change}`],
    ['a let in a block', `if (c) {\n  let o = options;\n  o = {};\n  ${change}}\n`],
    ['a let in a function', `function f() {\n  let o = options;\n  o = {};\n  ${change}}\n`],
  ])('keeps the keys of the original after %s', (_name, source) => {
    expect(keysOf(`${tls}${object}${source}${call}`)).toEqual(['ALPNProtocols']);
  });
});

describe('a change through a name that may still hold the object', () => {
  it.each([
    ['a new value in a branch', `let o = options;\nif (c) o = {};\n${change}`],
    ['a new value after &&', `let o = options;\nc && (o = {});\n${change}`],
    ['a new value in a try block', `let o = options;\ntry {\n  o = make();\n} catch {}\n${change}`],
    ['a new value in a loop', `let o = options;\nwhile (c) {\n  o = {};\n}\n${change}`],
    [
      'a change in a function that runs at any time',
      `let o = options;\nfunction f() {\n  ${change}}\no = {};\n`,
    ],
    [
      'a change in a class field',
      `let o = options;\nclass A {\n  f = (o.ALPNProtocols = undefined);\n}\no = {};\n`,
    ],
    [
      'a function that gives the name the object',
      `let o = {};\nreset();\n${change}function reset() {\n  o = options;\n}\n`,
    ],
    [
      'a loop that gives the name the object after the change',
      `let o = {};\nwhile (c) {\n  ${change}  o = options;\n}\n`,
    ],
    [
      'a for loop that gives the name a new value',
      `for (let o = options; c; o = {}) {\n  ${change}}\n`,
    ],
    ['a fallback write', `let o = null;\no ??= options;\n${change}`],
    ['a fallback write with ||=', `let o;\no ||= options;\n${change}`],
    [
      'a new value of the name that the name was set from',
      `let p = options;\nlet o = p;\np = {};\n${change}`,
    ],
    ['a var', `var o = options;\no = {};\n${change}`],
  ])('reads no keys after %s', (_name, source) => {
    expect(keysOf(`${tls}${object}${source}${call}`)).toEqual([]);
  });
});
