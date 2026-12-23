import { describe, expect, it } from 'vite-plus/test';

import { entry, reached } from './reached.ts';
import type { Source } from './reached.ts';

type Files = { registry?: string; socket?: string; page?: string };

const registryCode = `const registry = { handlers: {}, tests: {} };
registry.list = function (items) {
  items.sort((a, b) => (a.key > b.key) - (a.key < b.key));
  return value => {
    for (const { run } of items) {
      run(value);
    }
  };
};
registry.optional = function (run) {
  return value => (value === null ? null : run(value));
};
registry.handlers.text = function (value) {
  return String(value);
};
module.exports = { registry };`;
const socketCode = `const { registry } = require('./registry.js');
const { open } = require('./open.js');
class Socket {
  constructor(value) {
    registry.handlers.SocketInit(value);
  }
}
registry.handlers.SocketInit = registry.list([
  { key: 'text', run: registry.handlers.text },
  { key: 'agent', run: () => open() }
]);
module.exports = { Socket };`;
const pageCode = `const { registry } = require('./registry.js');
const { Socket } = require('./socket.js');
exports.Socket = Socket;
exports.errors = function (value) {
  return registry.handlers.text(value);
};`;

const files = ['registry.js', 'socket.js', 'open.js'];

/** What `open.js` and `socket.js` keep when the entry uses the export `name` of `page.js`. */
function keptBy(name: string, code: Files = {}): string[] {
  const source = (text: string): Source => ({
    code: text,
    imports: Object.fromEntries(
      files
        .filter(file => text.includes(`'./${file}'`))
        .map(file => [`require-call:./${file}`, file]),
    ),
  });
  const kept = reached({
    'index.js': entry(`import { ${name} } from './page.js';\n${name}();`, {
      './page.js': 'page.js',
    }),
    'page.js': source(code.page ?? pageCode),
    'registry.js': source(code.registry ?? registryCode),
    'socket.js': source(code.socket ?? socketCode),
    'open.js': {
      code: "const fs = require('node:fs');\nexports.open = () => fs.watch('.');",
    },
  });
  return [...(kept['socket.js'] ?? []), ...(kept['open.js'] ?? [])];
}

const change = (code: string, from: string, to: string): string => {
  expect(code).toContain(from);
  return code.replace(from, to);
};
const inSocket = (from: string, to: string): Files => ({ socket: change(socketCode, from, to) });
const inRegistry = (from: string, to: string): Files => ({
  registry: change(registryCode, from, to),
});
const inPage = (line: string): Files => ({ page: `${pageCode}\n${line}` });
const open = ['node:fs.watch'];
const item = "{ key: 'agent', run: () => open() }";

describe('a function that a module adds to an object of another module', () => {
  it('counts with the module that adds it', () => {
    expect(keptBy('errors')).toEqual([]);
    expect(keptBy('Socket')).toEqual(open);
  });

  it('waits when it is the whole value', () => {
    const files = inSocket(
      'module.exports',
      "registry.handlers['a.b or c'] = function (value) {\n  return open(value);\n};\nmodule.exports",
    );
    expect(keptBy('errors', files)).toEqual([]);
    expect(keptBy('Socket', files)).toEqual(open);
    const read = "exports.other = value => registry.handlers['a.b or c'](value);";
    expect(keptBy('other', { ...files, ...inPage(read) })).toEqual(open);
    expect(keptBy('errors', { ...files, ...inPage(read) })).toEqual([]);
  });

  it('waits when it is in a list for a function in the list', () => {
    const code = `{ key: 'list', run: registry.optional(registry.list([${item}])) }`;
    expect(keptBy('errors', inSocket(item, code))).toEqual(open);
    const nested = `{ key: 'list', run: registry.list([${item}]) }`;
    expect(keptBy('errors', inSocket(item, nested))).toEqual([]);
  });

  it('waits when the code of the function uses an API itself', () => {
    const { socket = '' } = inSocket('open()', "fs.watchFile('.')");
    const code = `const fs = require('node:fs');\n${socket}`;
    expect(keptBy('errors', { socket: code })).toEqual([]);
    expect(keptBy('Socket', { socket: code })).toEqual(['node:fs.watchFile']);
  });
});

it('waits when another member of the object gets a function from elsewhere', () => {
  expect(keptBy('errors', inPage('registry.tests.run = handler;'))).toEqual([]);
  expect(keptBy('errors', inRegistry('tests: {}', 'tests: { run }'))).toEqual([]);
  expect(keptBy('errors', inPage('registry.handlers.run = registry.optional(run);'))).toEqual([]);
});

describe('other code that reads what a module adds', () => {
  it('counts it with the code that reads the key', () => {
    const read = inPage('exports.other = value => registry.handlers.SocketInit(value);');
    expect(keptBy('other', read)).toEqual(open);
    expect(keptBy('errors', read)).toEqual([]);
  });

  it('counts it with code that can read any key', () => {
    const read = inPage('exports.other = (name, value) => registry.handlers[name](value);');
    expect(keptBy('other', read)).toEqual(open);
    expect(keptBy('errors', read)).toEqual([]);
    const all = inPage('exports.other = () => Object.values(registry.handlers);');
    expect(keptBy('other', all)).toEqual(open);
  });

  it('counts what a function reads straight from a require', () => {
    const read = (key: string): Files =>
      inPage(`exports.other = value => require('./registry.js').registry.${key}(value);`);
    expect(keptBy('errors', read('tests.page'))).toEqual([]);
    expect(keptBy('errors', read('handlers.text'))).toEqual([]);
    expect(keptBy('errors', read('handlers.SocketInit'))).toEqual(open);
    expect(keptBy('errors', read('handlers'))).toEqual(open);
  });
});

describe('a statement that can run the function when the module loads', () => {
  it.each([
    ['calls the value', inSocket(']);', '])(1);')],
    [
      'reads the key',
      inSocket('module.exports', 'registry.handlers.SocketInit(1);\nmodule.exports'),
    ],
    ['calls the function in the list', inSocket(item, "{ key: 'agent', run: (() => open())() }")],
    ['spreads the list', inSocket('list([', 'list(...[1], [')],
    ['spreads an item', inSocket(item, '...[{ run: () => open() }]')],
    ['has a getter', inSocket(item, '{ get key() {\n  return open();\n} }')],
    ['has a computed key', inSocket(item, '{ [open()]: 1 }')],
    ['has another object', inSocket(item, '{ key: { valueOf: () => open() } }')],
    [
      'gives the function itself',
      inSocket(`[\n  { key: 'text', run: registry.handlers.text },\n  ${item}\n]`, '() => open()'),
    ],
    ['calls a function of another object', inSocket('= registry.list(', '= Object.values(')],
    ['calls a function that is not known', inSocket('registry.list(', 'registry.other(')],
    [
      'adds to a member that is not known',
      inSocket('handlers.SocketInit = ', 'others.SocketInit = '),
    ],
  ])('counts it at load when it %s', (_, code) => {
    expect(keptBy('errors', code)).toEqual(open);
  });
});

describe('a function that does more with its list than keep it', () => {
  it.each([
    ['runs an item', inRegistry('items.sort(', 'items[0].run();\n  items.sort(')],
    ['passes the list on', inRegistry('items.sort(', 'check(items);\n  items.sort(')],
    ['calls a method of an item to sort', inRegistry('(a.key > b.key)', '(a.run() > b.key)')],
    ['passes an item on to sort', inRegistry('(a.key > b.key)', '(check(a) > b.key)')],
    [
      'sorts with another function',
      inRegistry('(a, b) => (a.key > b.key) - (a.key < b.key)', 'compare'),
    ],
    ['uses what the sort gives', inRegistry('items.sort(', 'const sorted = items.sort(')],
    ['reads its arguments', inRegistry('items.sort(', 'arguments[0][0].run();\n  items.sort(')],
    ['is set again', inRegistry('module.exports', 'registry.list = other;\nmodule.exports')],
  ])('counts it at load when it %s', (_, code) => {
    expect(keptBy('errors', code)).toEqual(open);
  });
});

const setter = '{ handlers: { set SocketInit(value) {\n  value();\n} }';
const wholeModule: Files = {
  registry: change(registryCode, '{ registry }', 'registry'),
  socket: change(socketCode, '{ registry }', 'registry'),
  page: change(pageCode, '{ registry }', 'registry'),
};

// `this` in such a function can be the object, and read any key.
const fromElsewhere: [string, Files][] = [
  ['gets a handler from elsewhere', inPage('registry.handlers.run = handler;')],
  ['gets a handler that a call gives', inPage('registry.handlers.run = make();')],
  ['gets a function from elsewhere', inPage('registry.run = run;')],
  ['gets a function in a member that is not known', inPage('registry[name].run = run;')],
  ['has a handler from elsewhere', inRegistry('handlers: {}', 'handlers: { run }')],
  [
    'has a handler from a require',
    inRegistry('handlers: {}', "handlers: { run: require('run').run }"),
  ],
  ['has a function from elsewhere', inRegistry('{ handlers: {}', '{ run, handlers: {}')],
];

describe('an object that other code can read in a way that is not seen', () => {
  it.each([
    ['is passed on', inPage('register(registry);')],
    ['is an export of another module', inPage('exports.registry = registry;')],
    ['is destructured', inPage('const { handlers } = registry;')],
    ['has a changed function', inPage('registry.list = items => items[0].run();')],
    [
      'gets a function that reads `this`',
      inPage('registry.run = function () {\n  this.handlers.SocketInit();\n};'),
    ],
    [
      'gets a handler that reads `this`',
      inPage('registry.handlers.run = function () {\n  this.SocketInit();\n};'),
    ],
    [
      'has a function that reads `this`',
      inRegistry('return String(value);', 'return this.SocketInit(value);'),
    ],
    ...fromElsewhere,
    [
      'is passed on by its own module',
      inRegistry('module.exports', 'register(registry);\nmodule.exports'),
    ],
    ['is the whole module', wholeModule],
    ['has a setter', inRegistry('{ handlers: {}', setter)],
    [
      'is read from a require',
      inPage("exports.other = () => use(require('./registry.js').registry);"),
    ],
    [
      'is required by a computed key',
      inPage("exports.other = name => require('./registry.js').registry.handlers[name]();"),
    ],
    [
      'is in a module that is passed on',
      inPage("exports.other = () => use(require('./registry.js'));"),
    ],
  ])('counts what is added at load when it %s', (_, code) => {
    expect(keptBy('errors', code)).toEqual(open);
  });

  it('reads the members of the whole module', () => {
    const page = (use: string): Files => ({
      page: change(pageCode, '{ registry }', 'lib').replace('registry.handlers', use),
    });
    expect(keptBy('errors', page('lib.registry.handlers'))).toEqual(open);
  });
});
