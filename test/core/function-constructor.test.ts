import { describe, expect, it } from 'vite-plus/test';

import { apis, handler, report, top } from './startup-project.ts';

const api = 'Function(string)';
const asyncFunction = 'const AF = (async () => {}).constructor;';

// Each of these was run on workerd 1.20261217.1, and each throws in a request.
const reached: [string, string][] = [
  ['Function.apply', "const params = ['a', 'return a']; Function.apply(this, params)"],
  ['Function.call', "Function.call(null, 'a', 'return a')"],
  ['Reflect.construct', "Reflect.construct(Function, ['a', 'return a'])"],
  ['a const of Function', "const F = Function; new F('return 1')"],
  ['a const of an async constructor', `${asyncFunction} new AF('return 1')`],
  [
    'a prototype',
    "const AF = Object.getPrototypeOf(async function () {}).constructor; new AF('return 1')",
  ],
  [
    'a condition in the call',
    `${asyncFunction} const a = Math.random() > 1; new (a ? AF : Function)('return 1')`,
  ],
  [
    'a condition in a name',
    `${asyncFunction} let i = Math.random() > 1 ? AF : Function; new i('return 1')`,
  ],
  ['Function.bind.apply', "new (Function.bind.apply(Function, [null, 'return 1']))()"],
  ['Function.bind', "new (Function.bind(null, 'return 1'))()"],
  [
    'a list from a compiler',
    'const l = [1]; new (Function.bind.apply(Function, [null].concat(l)))',
  ],
  ['a generator', "const GF = (function* () {}).constructor; new GF('yield 1')"],
  ['a name of a name', "const F = Function; const G = F; G('return 1')"],
  ['the global object', "const F = globalThis.Function; F.apply(null, ['return 1'])"],
  ['Reflect.construct of a name', `${asyncFunction} Reflect.construct(AF, ['return 1'])`],
];

const nothing: string[] = [
  "Function.apply(null, ['return this'])()",
  "Function.call(null, 'return this')()",
  "Reflect.construct(Function, ['return this'])()",
  "const F = Function; F('return this')()",
  "new (Function.bind.apply(Function, [null, 'return this']))()",
  'Function.apply(this)',
  'Function.apply(this, [])',
  'Function.call(this)',
  'Reflect.construct(Function, [])',
  'new (Function.bind.apply(Function, [null]))()',
  'Function.bind(null, "return 1")',
  "const fn = x => x; fn.apply(null, ['a']); fn.call(null, 'a')",
  "Function.prototype.apply.call(x => x, null, ['a'])",
  'Function.prototype.call.apply(x => x, [null])',
  "const fn = x => x; Reflect.construct(fn, ['a'])",
  "Date.bind.apply(Date, [null, 'a'])",
  `${asyncFunction} AF.apply(null, ['return 1'])`,
  `${asyncFunction} const is = x => x instanceof AF || x.constructor === AF; is(1)`,
  "const fn = x => x; const F = Math.random() > 1 ? Function : fn; new F('a')",
  "let F = Function; F = x => x; F('a')",
  "var F = Function; var F = x => x; F('a')",
  "const F = Function; { const F = x => x; F('a') }",
  "const F = Function; (F => F('a'))(x => x)",
  "(context => { var Function = context.Function; Function('a') })(globalThis)",
  "const fn = x => x; const F = fn.constructor; F('a')",
  'const a = b; const b = a; a("1")',
];

describe('the Function constructor, reached in another way', () => {
  it.each(reached)('is a finding in a handler through %s', async (_name, body) => {
    expect(await apis(handler(body))).toEqual([api]);
  });

  it.each(reached)('is no finding as the module loads through %s', async (_name, body) => {
    expect(await apis(top(body))).toEqual([]);
  });

  it.each(nothing)('is no finding anywhere for %s', async body => {
    expect(await apis(handler(body))).toEqual([]);
  });

  it('follows a name that is declared after the function that reads it', async () => {
    const code =
      "function run() { return new AF('a') }\nconst AF = (async () => {}).constructor;\n";
    expect(await apis(`${code}${handler('run()')}`)).toEqual([api]);
  });

  it.each(["Function.apply(null, ['return 1'])", "const F = Function; new F('return 1')"])(
    'keeps %s guarded in a try',
    async body => {
      const found = await report(handler(`try { ${body} } catch {}`));
      expect(found.findings).toEqual([]);
      expect(found.guarded.map(finding => finding.api)).toEqual([api]);
    },
  );

  it('is a warning in a function of a package', async () => {
    const files = {
      'index.js': `import { run } from 'lib';\nrun([]);\n${handler('')}`,
      'node_modules/lib/package.json':
        '{ "name": "lib", "version": "1.0.0", "type": "module", "exports": "./index.js" }',
      'node_modules/lib/index.js':
        'export function run(params) { return Function.apply(this, params); }\n',
    };
    const { findings } = await report(files);
    expect(findings).toMatchObject([{ api, level: 'warning' }]);
  });
});

describe('the same forms on vercel-edge, which refuses Function', () => {
  it.each([
    "Function.apply(null, ['return 1'])",
    "Function.call(null, 'return 1')",
    "Reflect.construct(Function, ['return 1'])",
    `${asyncFunction} new (Math.random() ? AF : Function)('return 1')`,
  ])('is a finding for %s', async body => {
    expect(await apis(handler(body), { target: 'vercel-edge' })).toEqual([api]);
  });

  // A finding here is an error also in a package, and `zod` and `core-js` hold `Function` in a name
  // for calls that never run.
  it.each([
    "const F = Function; new F('a')",
    "const F = Function; F.apply(null, ['a'])",
    `${asyncFunction} new AF('a')`,
  ])('says nothing for %s', async body => {
    expect(await apis(handler(body), { target: 'vercel-edge' })).toEqual([]);
  });
});
