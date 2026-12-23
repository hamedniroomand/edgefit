import { describe, expect, it } from 'vite-plus/test';

import { fs } from './cjs-lib.ts';
import { entry, reached } from './reached.ts';
import type { Source } from './reached.ts';

type Files = { global?: string; agent?: string; base?: string; holder?: string };

const agentCode = `const Base = require('./base.js');
const kFactory = Symbol('factory');
function makeClient() {
  return fs.watch('.');
}
class Agent extends Base {
  #open = true;
  constructor({ factory = makeClient, ...options } = {}) {
    if (typeof factory !== 'function') {
      throw new Error('factory');
    }
    super(options);
    this[kFactory] = factory;
    this.done = () => {
      this.emit('done');
    };
  }
  dispatch() {
    return this[kFactory]();
  }
}
module.exports = Agent;`;
const baseCode =
  "const EventEmitter = require('node:events');\nclass Base extends EventEmitter {\n  constructor(options) {\n    super();\n    this.options = options?.web ?? {};\n  }\n}\nmodule.exports = Base;";
const holderCode =
  "class Holder {\n  #agent;\n  constructor(agent) {\n    if (!agent || typeof agent.dispatch !== 'function') {\n      throw new Error('agent');\n    }\n    this.#agent = agent;\n    this.url = agent.url;\n  }\n}\nmodule.exports = Holder;";
const globalCode = `const key = Symbol.for('agent');
const Agent = require('./agent.js');
const Holder = require('./holder.js');
let fallback;
if (getAgent() === undefined) {
  setAgent(new Agent());
}
function setAgent(agent) {
  if (!agent || typeof agent.dispatch !== 'function') {
    throw new Error('agent');
  }
  try {
    Object.defineProperty(globalThis, key, { value: agent, writable: true });
  } catch (error) {
    fallback = agent;
    return;
  }
  const holder = agent instanceof Holder ? agent : new Holder(agent);
  Object.defineProperty(globalThis, Symbol.for('old'), { value: 1 });
  fallback = holder;
}
function getAgent() {
  return globalThis[key] ?? fallback;
}
function other() {}
module.exports = { setAgent, getAgent, other };`;

/** What `agent.js` keeps when the entry uses the export `name` of the module that makes the agent. */
function agentOf(name: string, files: Files = {}): string[] | undefined {
  const requires = (code: string): Source => ({
    code: `${fs}${code}`,
    imports: Object.fromEntries(
      ['agent.js', 'base.js', 'holder.js']
        .filter(file => code.includes(`require('./${file}')`))
        .map(file => [`require-call:./${file}`, file]),
    ),
  });
  return reached({
    'index.js': entry(`import { ${name} } from './global.js';\n${name}();`, {
      './global.js': 'global.js',
    }),
    'global.js': requires(files.global ?? globalCode),
    'agent.js': requires(files.agent ?? agentCode),
    'base.js': requires(files.base ?? baseCode),
    'holder.js': requires(files.holder ?? holderCode),
  })['agent.js'];
}

const replaced = (code: string, from: string, to: string): string => {
  expect(code).toContain(from);
  return code.replace(from, to);
};

describe('an instance that a module makes at load and only keeps', () => {
  it('counts with the functions that read it', () => {
    expect(agentOf('other')).toEqual([]);
    expect(agentOf('getAgent')).toEqual(['node:fs.watch']);
    expect(agentOf('setAgent')).toEqual(['node:fs.watch']);
  });

  it('counts with a function that calls the function that reads it', () => {
    const code = replaced(
      globalCode,
      'function other() {}',
      'function other() {\n  getAgent().dispatch();\n}',
    );
    expect(agentOf('other', { global: code })).toEqual(['node:fs.watch']);
  });

  it('counts what the constructor runs when the module loads', () => {
    const code = replaced(agentCode, 'super(options);', "super(options);\n    fs.watchFile('.');");
    expect(agentOf('other', { agent: code })).toEqual(['node:fs.watchFile']);
    const field = replaced(agentCode, '#open = true;', "#open = fs.watchFile('.');");
    expect(agentOf('other', { agent: field })).toEqual(['node:fs.watchFile']);
  });

  it('has a method with the name `set`', () => {
    const code = replaced(agentCode, 'dispatch() {', 'set(value) {}\n  dispatch() {');
    expect(agentOf('other', { agent: code })).toEqual([]);
  });

  it('is kept in a variable alone', () => {
    const code =
      "const Agent = require('./agent.js');\nlet agent;\nagent = new Agent();\nexports.getAgent = () => agent;\nexports.other = () => {};";
    expect(agentOf('other', { global: code })).toEqual([]);
    expect(agentOf('getAgent', { global: code })).toEqual(['node:fs.watch']);
  });

  it('is an export', () => {
    const code =
      "const Agent = require('./agent.js');\nexports.agent = new Agent();\nexports.other = () => {};\nexports.run = () => exports.agent.dispatch();";
    expect(agentOf('other', { global: code })).toEqual([]);
    expect(agentOf('agent', { global: code })).toEqual(['node:fs.watch']);
    expect(agentOf('run', { global: code })).toEqual(['node:fs.watch']);
  });
});

describe('a constructor that can run a method of the instance', () => {
  const inAgent = (line: string): Files => ({
    agent: replaced(agentCode, 'super(options);', `super(options);\n    ${line}`),
  });
  const inBase = (line: string): Files => ({
    base: replaced(baseCode, 'super();', `super();\n    ${line}`),
  });

  it.each([
    ['calls a method', inAgent('this.dispatch();')],
    ['passes the instance on', inAgent('register(this);')],
    ['passes on a function with the instance', inAgent('setTimeout(() => this.dispatch());')],
    ['reads the prototype', inAgent('new.target.prototype.dispatch.call(1);')],
    ['calls a method of the parent', inAgent('super.on(1);')],
    ['calls the function that it gets', inAgent('factory();')],
    ['calls a method in the class that it extends', inBase('this.dispatch();')],
    ['returns the instance', inBase('return [this];')],
  ])('counts all of the class when it %s', (_, files) => {
    expect(agentOf('other', files)).toEqual(['node:fs.watch']);
  });
});

const withDescriptor: Files = {
  agent: replaced(
    agentCode,
    'module.exports',
    "Object.defineProperty(Agent.prototype, 'done', { set(value) {\n  this.dispatch();\n} });\nmodule.exports",
  ),
};

describe('a class whose instance can run code when it is written or read', () => {
  it.each([
    ['has a property descriptor with a setter', withDescriptor],
    [
      'has a setter',
      {
        agent: replaced(
          agentCode,
          'dispatch() {',
          'set done(value) {\n    this.dispatch();\n  }\n  dispatch() {',
        ),
      },
    ],
    [
      'extends a class that has a setter',
      {
        base: replaced(
          baseCode,
          'constructor(',
          'set done(value) {\n    this.dispatch();\n  }\n  constructor(',
        ),
      },
    ],
    ['extends a class that is not known', { base: "module.exports = require('stream').Readable;" }],
    [
      'has a getter for a key that code reads',
      {
        agent: replaced(
          agentCode,
          'dispatch() {',
          'get url() {\n    return this.dispatch();\n  }\n  dispatch() {',
        ),
      },
    ],
    [
      'is a function',
      {
        agent:
          "function Agent() {\n  this.dispatch();\n}\nAgent.prototype.dispatch = () => fs.watch('.');\nmodule.exports = Agent;",
      },
    ],
  ])('counts all of the class when it %s', (_, files: Files) => {
    expect(agentOf('other', files)).toEqual(['node:fs.watch']);
  });
});

describe('code that can use the instance when the module loads', () => {
  const inSet = (line: string): Files => ({
    global: replaced(globalCode, 'try {', `${line}\n  try {`),
  });
  const after = (line: string): Files => ({ global: `${globalCode}\n${line}` });

  it.each([
    ['calls a method', inSet('agent.dispatch();')],
    ['passes it on', inSet('register(agent);')],
    ['passes it on in a list', inSet('register([agent]);')],
    ['keeps it in an object that other code sees', inSet('registry.agent = agent;')],
    ['calls a method later', inSet('setTimeout(() => agent.dispatch());')],
    ['reads its members', inSet('const { dispatch } = agent;\n  dispatch();')],
    ['reads a method', inSet('const run = agent.dispatch;\n  run();')],
    ['adds it to text', inSet("const text = agent + '';")],
    ['calls a method through another name', inSet('const same = agent;\n  same.dispatch();')],
    ['reads the variable at load', after('fallback.dispatch();')],
    ['calls the function that reads it at load', after('getAgent().dispatch();')],
    [
      'exports the variable',
      { global: replaced(globalCode, 'getAgent, other }', 'getAgent, other, fallback }') },
    ],
  ])('counts all of the class when a module %s', (_, files) => {
    expect(agentOf('other', files)).toEqual(['node:fs.watch']);
  });

  it.each([
    ['calls it', 'agent.dispatch();'],
    ['passes it on', 'register(agent);'],
    ['reads it with a getter', 'this.done = agent.done.now;'],
  ])('counts all of the class when the constructor that gets it %s', (_, line) => {
    const holder = replaced(
      holderCode,
      'this.#agent = agent;',
      `this.#agent = agent;\n    ${line}`,
    );
    expect(agentOf('other', { holder })).toEqual(['node:fs.watch']);
  });

  it.each([
    ['a key that is text', "const key = 'agent';"],
    ['a key of another module', "const { key } = require('./base.js');"],
    ['a key that another module can give', "const key = require('./base.js').key;"],
  ])('counts all of the class with %s', (_, line) => {
    const global = replaced(globalCode, "const key = Symbol.for('agent');", line);
    expect(agentOf('other', { global })).toEqual(['node:fs.watch']);
  });
});
