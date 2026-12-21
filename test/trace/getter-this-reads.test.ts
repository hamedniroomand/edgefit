import { describe, expect, it } from 'vite-plus/test';

import { reached } from './reached.ts';

const fs = "const fs = require('node:fs');\n";
const swcExport =
  'function _export(target, all) {\n  for (var name in all) Object.defineProperty(target, name, { enumerable: true, get: all[name] });\n}\n';
const functions =
  "function local() {\n  return fs.watch('.');\n}\nfunction dead() {\n  return fs.watchFile('.');\n}\nfunction other() {\n  return this.used();\n}\n";

/** The API usages that `lib.js` keeps when a CommonJS entry calls its export `other` as a method. */
function calledOf(code: string): string[] | undefined {
  return reached({
    'index.js': {
      code: "const lib = require('./lib.js');\nlib.other();",
      imports: { 'require-call:./lib.js': 'lib.js' },
    },
    'lib.js': { code: `${fs}${code}` },
  })['lib.js'];
}

describe('a function that a CommonJS getter export returns', () => {
  it.each([
    [
      'the _export helper that SWC writes',
      `${swcExport}_export(exports, {\n  other: function () { return other; },\n  used: function () { return local; },\n  dead: function () { return dead; },\n});\n`,
    ],
    [
      'Object.defineProperty with get',
      "Object.defineProperty(exports, 'other', { get: function () { return other; } });\nObject.defineProperty(exports, 'used', { get: () => local });\nObject.defineProperty(exports, 'dead', { get() { return dead; } });\n",
    ],
    [
      '__defineGetter__',
      "exports.__defineGetter__('other', function () { return other; });\nexports.__defineGetter__('used', function () { return local; });\nexports.__defineGetter__('dead', function () { return dead; });\n",
    ],
  ])('counts its this reads for %s', (_, exportsCode) => {
    expect(calledOf(`${exportsCode}${functions}`)).toEqual(['node:fs.watch']);
  });

  it('keeps a getter that does more than return a name as a function that runs when it is read', () => {
    const code = `${swcExport}_export(exports, {\n  other: function () { fs.stat('.'); return other; },\n  used: function () { return local; },\n  dead: function () { return dead; },\n});\n${functions}`;
    // The getter is not the function it returns, so `this.used` in `other` is not an export read.
    expect(calledOf(code)).toEqual(['node:fs.stat']);
  });
});
