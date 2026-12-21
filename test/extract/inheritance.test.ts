import { describe, expect, it } from 'vite-plus/test';

import { extractUsages } from '@/extract/index.ts';
import { usagesOf } from '~/helpers.ts';

describe('extracting a Node.js parent class', () => {
  it('uses the class, and not the whole module, when a class extends it', () => {
    const source = "import { EventEmitter } from 'node:events';\nclass App extends EventEmitter {}";
    expect(usagesOf(source)).toEqual([
      'api node:events',
      'api node:events.EventEmitter',
      'dynamic node:events.EventEmitter',
    ]);
  });

  it('uses the class when util.inherits sets it as the parent', () => {
    const source =
      "import { inherits } from 'node:util';\nimport { EventEmitter } from 'node:events';\ninherits(Sub, EventEmitter);";
    expect(usagesOf(source)).toEqual([
      'api node:util',
      'api node:util.inherits',
      'api node:events',
      'api node:events.EventEmitter',
      'dynamic node:events.EventEmitter',
    ]);
  });

  it('visits a call with a missing parent argument as an ordinary call', () => {
    expect(usagesOf("import { inherits } from 'node:util';\ninherits(Sub);")).toEqual([
      'api node:util',
      'api node:util.inherits',
    ]);
  });

  it('visits a global parent class as an ordinary reference', () => {
    expect(usagesOf('class Failure extends Error {}', 'src/input.ts', new Set(['Error']))).toEqual([
      'api Error',
    ]);
  });
});

describe('extracting a CommonJS parent class', () => {
  it('follows a class that extends a required module', () => {
    const source = "const Emitter = require('events');\nclass Application extends Emitter {}";
    expect(usagesOf(source)).toEqual(['api node:events', 'api node:events', 'dynamic node:events']);
  });

  it('follows util.inherits read from a require call', () => {
    const source =
      "const inherits = require('util').inherits;\nconst EventEmitter = require('events');\ninherits(SonicBoom, EventEmitter);";
    expect(usagesOf(source)).toEqual([
      'api node:util.inherits',
      'api node:events',
      'api node:util.inherits',
      'api node:events',
      'dynamic node:events',
    ]);
  });

  it('follows util.inherits on a required util', () => {
    const source =
      "const util = require('util');\nconst EventEmitter = require('events');\nutil.inherits(A, EventEmitter);";
    expect(usagesOf(source)).toEqual([
      'api node:util',
      'api node:events',
      'api node:util.inherits',
      'api node:events',
      'dynamic node:events',
    ]);
  });

  it('follows util.inherits on a default import of util', () => {
    const source =
      "import util from 'util';\nimport EventEmitter from 'events';\nutil.inherits(A, EventEmitter);";
    expect(usagesOf(source)).toContain('dynamic node:events');
  });

  it('does not treat a nested inherits as util.inherits', () => {
    const source =
      "import util from 'util';\nimport { EventEmitter } from 'events';\nutil.x.inherits(A, EventEmitter);";
    const reasons = extractUsages('src/input.ts', source, {
      globals: new Set(),
      nodeEnv: 'production',
    })
      .filter(usage => usage.kind === 'dynamic')
      .map(usage => usage.reason);
    expect(reasons).toEqual(['passed on as a value, so its members may be used elsewhere']);
  });
});

const url = new Set(['URL']);
const urlUsages = (source: string): string[] => usagesOf(source, 'src/input.ts', url);

describe('a static member that a subclass inherits', () => {
  it.each([
    ['a class declaration', 'class Link extends URL {}\nLink.createObjectURL(blob);'],
    ['a const class expression', 'const Link = class extends URL {};\nLink.createObjectURL(blob);'],
    [
      'a read in a function',
      'class Link extends URL {}\nexport const make = blob => Link.createObjectURL(blob);',
    ],
    [
      'a class with another static member',
      'class Link extends URL {\n  static parse() {}\n}\nLink.createObjectURL(blob);',
    ],
  ])('is a read of the parent member for %s', (_name, source) => {
    expect(urlUsages(source)).toEqual(['api URL', 'api URL.createObjectURL']);
  });

  it('is a read of the member of a parent class from a module', () => {
    const source =
      "import { EventEmitter } from 'node:events';\nclass Bus extends EventEmitter {}\nBus.once(bus, 'x');";
    expect(usagesOf(source)).toContain('api node:events.EventEmitter.once');
  });
});

describe('a static member that a subclass does not inherit', () => {
  it.each([
    [
      'a static method of the class',
      'class Link extends URL {\n  static createObjectURL() {}\n}\nLink.createObjectURL(blob);',
    ],
    [
      'a static field of the class',
      'class Link extends URL {\n  static createObjectURL = make;\n}\nLink.createObjectURL(blob);',
    ],
    [
      'a member that the file sets',
      'class Link extends URL {}\nLink.createObjectURL = make;\nLink.createObjectURL(blob);',
    ],
    [
      'a class with a static block',
      'class Link extends URL {\n  static { setup(this); }\n}\nLink.createObjectURL(blob);',
    ],
    [
      'a class passed to Object.assign',
      'class Link extends URL {}\nObject.assign(Link, helpers);\nLink.createObjectURL(blob);',
    ],
    ['the prototype', 'class Link extends URL {}\nLink.prototype.toString.call(link);'],
    ['a computed key', 'class Link extends URL {}\nLink[name](blob);'],
    ['a let class expression', 'let Link = class extends URL {};\nLink.createObjectURL(blob);'],
    [
      'a name that a nearer declaration shadows',
      'class Link extends URL {}\nfunction f(Link) {\n  Link.createObjectURL(blob);\n}',
    ],
  ])('is not a read of the parent member for %s', (_name, source) => {
    expect(urlUsages(source)).not.toContain('api URL.createObjectURL');
  });

  it('is not a read of a member of a parent that util.inherits links, which links prototypes only', () => {
    const source =
      "import { inherits } from 'node:util';\nimport { EventEmitter } from 'node:events';\nfunction Bus() {}\ninherits(Bus, EventEmitter);\nBus.once(bus, 'x');";
    expect(usagesOf(source)).not.toContain('api node:events.EventEmitter.once');
  });
});
