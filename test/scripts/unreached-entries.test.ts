import { inRange, missingMembers, problemsOf, uses } from '@scripts/unreached/entries.mjs';
import { describe, expect, it } from 'vite-plus/test';

const text = 'var nativeProtocol = nativeProtocols[protocol]; nativeProtocol.request(options);';

describe('the weekly check of the data entries', () => {
  it('finds each member that the text holds', () => {
    expect(missingMembers(text, { members: ['request'] })).toEqual([]);
  });

  it('names a member that the text does not hold', () => {
    expect(missingMembers(text, { members: ['request', 'upgrade'] })).toEqual(['upgrade']);
    expect(problemsOf(text, { members: ['upgrade'] })).toEqual([
      'no longer holds the member upgrade.',
    ]);
  });

  it('names an API that the text does not use, for an unreached entry', () => {
    expect(problemsOf(text, { apis: ['node:fs.watch'] })).toEqual([
      'no longer uses node:fs.watch.',
    ]);
    expect(problemsOf(text, { apis: ['nativeProtocol.request'] })).toEqual([]);
  });

  it('reads a Node.js member that the code imports by name', () => {
    expect(uses("const { spawn } = require('child_process');", 'node:child_process.spawn')).toBe(
      true,
    );
    expect(uses("require('child_process');", 'node:child_process.spawn')).toBe(false);
  });

  it('reads a deeper member through a name that holds its object', () => {
    const text = 'const { report } = process;\nconst previous = report.excludeNetwork;';
    expect(uses(text, 'node:process.report.excludeNetwork')).toBe(true);
    expect(uses('const { report } = process;', 'node:process.report.excludeNetwork')).toBe(false);
    expect(
      uses('options.report.excludeNetwork = true;', 'node:process.report.excludeNetwork'),
    ).toBe(false);
    const unrelated = 'process.exit(0);\noptions.report.excludeNetwork = true;';
    expect(uses(unrelated, 'node:process.report.excludeNetwork')).toBe(false);
    expect(
      uses(
        'const report = process.report;\nreport.excludeNetwork;',
        'node:process.report.excludeNetwork',
      ),
    ).toBe(true);
  });

  it('looks for the text before the computed part of an API', () => {
    expect(uses('const read = globalThis[name].args;', 'globalThis[<expression>]')).toBe(true);
    expect(uses('const read = globalThis.args;', 'globalThis[<expression>]')).toBe(false);
    expect(uses('const load = createRequire(root)(name);', 'require(<expression>)')).toBe(true);
    expect(uses('await import(name);', 'import(<expression>)')).toBe(true);
    expect(uses("require('fs');", 'import(<expression>)')).toBe(false);
    expect(problemsOf('const read = 1;', { apis: ['globalThis[<expression>]'] })).toEqual([
      'no longer uses globalThis[<expression>].',
    ]);
  });

  it.each([
    ["Function('binder', code)", true],
    ['const F = Function;\nnew F(code);', true],
    ['var $Function = Function;', true],
    ['Function.apply(null, [code]);', true],
    ['Function.call(null, code);', true],
    ['new (Function.bind.apply(Function, args))();', true],
    ['Reflect.construct(Function, [code]);', true],
    ['isAsyncFunction(fn);', false],
    ['type = Function.prototype;', false],
    ['Function.prototype.call(fn);', false],
    ['Reflect.construct(FunctionList, []);', false],
    ['// where a new Function is not available', false],
  ])('reads the constructor of functions in %s', (code, found) => {
    expect(uses(code, 'Function(string)')).toBe(found);
  });

  it('reads a range without a max as open', () => {
    expect(inRange('9.0.0', { min: '1.14.0' })).toBe(true);
    expect(inRange('1.13.0', { min: '1.14.0' })).toBe(false);
    expect(inRange('1.17.0', { min: '1.14.0', max: '1.16.1' })).toBe(false);
  });

  it('keeps a pre-release out of a range that ends in its major and minor', () => {
    expect(inRange('16.3.9-canary.1', { min: '16.3.8', max: '16.4.0' })).toBe(false);
  });
});
