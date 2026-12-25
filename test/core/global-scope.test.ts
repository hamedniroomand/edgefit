import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

import { check } from '@/core/check.ts';
import type { TargetReport } from '@/core/check.ts';
import type { TargetKey } from '@/types.ts';

const handler = (body: string): string =>
  `export default { async fetch() { ${body}; return new Response('ok') } };\n`;

/** A project whose entry is `body` and an empty handler, or the given files. */
async function report(
  body: string | Record<string, string>,
  target: TargetKey = 'workerd',
): Promise<TargetReport> {
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-global-'));
  const files = typeof body === 'string' ? { 'index.js': `${body}\n${handler('')}` } : body;
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  const { reports } = await check({
    root,
    includeSupported: true,
    config: { targets: [target], entry: 'index.js', workerd: { wranglerConfig: false } },
  });
  const [found] = reports;
  if (found === undefined) {
    throw new Error('no report');
  }
  return found;
}

const detail = 'is not allowed in global scope; the Worker does not start';

/** The APIs reported for global scope. */
async function failing(body: string | Record<string, string>): Promise<string[]> {
  const { findings } = await report(body);
  return findings.filter(finding => finding.detail === detail).map(finding => finding.api);
}

const aes = `{ name: 'AES-GCM', length: 256 }, true, ['encrypt']`;

// Each of these was run on workerd 1.20261217.1, and the Worker did not start.
const stops: [string, string][] = [
  ['const id = crypto.randomUUID();', 'crypto.randomUUID'],
  ['crypto.getRandomValues(new Uint8Array(4));', 'crypto.getRandomValues'],
  [`await crypto.subtle.generateKey(${aes});`, 'crypto.subtle.generateKey'],
  [`import * as c from 'node:crypto'; c.randomBytes(4);`, 'node:crypto.randomBytes'],
  [`import c from 'crypto'; c.randomUUID();`, 'node:crypto.randomUUID'],
  [`import { randomUUID } from 'node:crypto'; const id = randomUUID();`, 'node:crypto.randomUUID'],
  [`import { randomInt } from 'crypto'; randomInt(1, 4);`, 'node:crypto.randomInt'],
  [
    `import { randomFillSync as fill } from 'node:crypto'; fill(new Uint8Array(4));`,
    'node:crypto.randomFillSync',
  ],
  [`const id = require('node:crypto').randomUUID();`, 'node:crypto.randomUUID'],
  [`const { randomUUID } = require('crypto'); randomUUID();`, 'node:crypto.randomUUID'],
  [`import c from 'node:crypto'; (0, c.randomUUID)();`, 'node:crypto.randomUUID'],
  [
    `import { webcrypto } from 'node:crypto'; webcrypto.getRandomValues(new Uint8Array(4));`,
    'node:crypto.webcrypto.getRandomValues',
  ],
  ['globalThis.crypto.randomUUID();', 'crypto.randomUUID'],
  ['globalThis.setTimeout(() => {}, 1);', 'setTimeout'],
  ['self.setInterval(() => {}, 1000);', 'setInterval'],
  ['const { setTimeout: later } = globalThis; later(() => {}, 1);', 'setTimeout'],
  ['setImmediate(() => {});', 'setImmediate'],
  ['clearTimeout(1);', 'clearTimeout'],
  [`import { setTimeout } from 'node:timers'; setTimeout(() => {}, 1);`, 'node:timers.setTimeout'],
  [`import timers from 'timers'; timers.setInterval(() => {}, 1);`, 'node:timers.setInterval'],
  ['AbortSignal.timeout(5);', 'AbortSignal.timeout'],
  [`new WebSocket('wss://example.com');`, 'WebSocket'],
  [
    `import { connect } from 'cloudflare:sockets'; connect('example.com:80');`,
    'cloudflare:sockets.connect',
  ],
  [
    `import * as sockets from 'cloudflare:sockets'; sockets.connect('example.com:80');`,
    'cloudflare:sockets.connect',
  ],
  [`await fetch('http://example.com');`, 'fetch'],
  [`await fetch('http://example.com').then(response => response);`, 'fetch'],
  [`await caches.default.match('http://example.com/');`, 'caches.default.match'],
  [
    `import { setTimeout } from 'node:timers/promises'; await setTimeout(1);`,
    'node:timers/promises.setTimeout',
  ],
  ['export class A { static id = crypto.randomUUID(); }', 'crypto.randomUUID'],
  ['class A { static { setTimeout(() => {}, 1); } }', 'setTimeout'],
];

// Each of these was run on workerd too, and the Worker started.
const starts: string[] = [
  'export const f = crypto.randomUUID; export const { setTimeout: s } = globalThis;',
  `export { randomBytes } from 'node:crypto';`,
  `import { randomUUID } from 'node:crypto'; export const f = () => randomUUID();`,
  `fetch('http://example.com'); caches.default.match('http://example.com/');`,
  `await fetch('http://example.com').catch(() => {});`,
  `crypto.subtle.generateKey(${aes});`,
  `import { randomBytes, randomInt } from 'node:crypto'; randomBytes(4, () => {}); randomInt(4, done);`,
  `Math.random(); await crypto.subtle.digest('SHA-256', new Uint8Array(1)); scheduler.wait(1);`,
  'queueMicrotask(() => {}); process.nextTick(() => {}); new AbortController();',
  'let timer; clearTimeout(timer); clearTimeout(undefined); clearInterval();',
  'try { crypto.randomUUID(); setTimeout(() => {}, 1); } catch {}',
  'if (globalThis.nothing) { crypto.randomUUID(); }',
  'for (const x of []) { crypto.randomUUID(); }',
  'globalThis.nothing && crypto.randomUUID();',
  'const { a = crypto.randomUUID() } = { a: 1 };',
  'const crypto = { randomUUID: () => 1 }; crypto.randomUUID();',
  'globalThis.setTimeout = () => 0; setTimeout(() => {}, 1);',
];

describe('a call that workerd does not allow in global scope', () => {
  it.each(stops)('is an error for %s', async (body, api) => {
    expect(await failing(body)).toEqual([api]);
  });

  it.each(starts)('is no finding for %s', async body => {
    expect((await report(body)).findings).toEqual([]);
  });

  it('is an unsupported error with a fix', async () => {
    const [finding] = (await report('crypto.randomUUID();')).findings;
    expect(finding).toMatchObject({
      category: 'unsupported',
      level: 'error',
      message: `crypto.randomUUID ${detail}`,
      suggestion: { kind: 'change', text: expect.stringContaining('into a handler') as string },
    });
  });

  it('is no finding in a handler, where the API stays supported', async () => {
    const body = `crypto.randomUUID(); setTimeout(() => {}, 1); await fetch('data:,a'); randomUUID()`;
    const found = await report({
      'index.js': `import { randomUUID } from 'node:crypto';\n${handler(body)}`,
    });
    expect(found.findings).toEqual([]);
    const supported = found.supported.map(entry => entry.api);
    expect(supported).toContain('crypto.randomUUID');
    expect(supported).toContain('node:crypto.randomUUID');
  });

  it('is no finding for a name that another file of the project exports', async () => {
    const files = {
      'index.js': `import { setTimeout } from './mine.js'; setTimeout(() => {});\n${handler('')}`,
      'mine.js': 'export const setTimeout = () => {};\n',
    };
    expect(await failing(files)).toEqual([]);
  });
});

describe('a call in global scope in other files and on other targets', () => {
  it('follows a re-export of the API', async () => {
    const files = {
      'index.js': `import { randomUUID } from './m.js'; randomUUID();\n${handler('')}`,
      'm.js': `export { randomUUID } from 'node:crypto';\n`,
    };
    expect(await failing(files)).toEqual(['node:crypto.randomUUID']);
  });

  it.each(['bun', 'deno', 'netlify-edge', 'vercel-edge'] as const)(
    'reports the import of the Workers module on %s, and not the calls',
    async t => {
      const body = `crypto.randomUUID(); setTimeout(() => {}, 1); await fetch('http://example.com');
      import { connect } from 'cloudflare:sockets'; connect('example.com:80');`;
      const { findings, supported } = await report(body, t);
      expect(findings.filter(finding => finding.detail === detail)).toEqual([]);
      const names = [...findings, ...supported].map(entry => entry.api);
      expect(names.filter(api => api.startsWith('cloudflare:'))).toEqual(['cloudflare:sockets']);
    },
  );
});

const uuid = 'export const id = crypto.randomUUID();\n';

describe('a call in the global scope of an imported module', () => {
  const fails: [string, Record<string, string>][] = [
    ['a static import', { 'index.js': `import './m.js';\n${handler('')}`, 'm.js': uuid }],
    [
      'a require() in global scope',
      {
        'index.js': `require('./m.cjs');\n${handler('')}`,
        'm.cjs': 'exports.id = crypto.randomUUID();\n',
      },
    ],
    [
      'an import() in global scope',
      { 'index.js': `await import('./m.js');\n${handler('')}`, 'm.js': uuid },
    ],
    [
      'a module that is also imported statically',
      { 'index.js': `import './m.js';\n${handler(`await import('./m.js')`)}`, 'm.js': uuid },
    ],
  ];

  it.each(fails)('is an error after %s', async (_name, files) => {
    expect(await failing(files)).toEqual(['crypto.randomUUID']);
  });
});

describe('a module that only a handler loads', () => {
  const runs: [string, Record<string, string>][] = [
    ['an import() in a handler', { 'index.js': handler(`await import('./m.js')`), 'm.js': uuid }],
    [
      'a static import below such an import()',
      {
        'index.js': handler(`await import('./c.js')`),
        'c.js': `import './m.js';\n`,
        'm.js': uuid,
      },
    ],
    [
      'a require() in a handler',
      {
        'index.js': handler(`require('./a.cjs')`),
        'a.cjs': `require('./m.cjs');\n`,
        'm.cjs': 'exports.id = crypto.randomUUID();\n',
      },
    ],
    [
      'an import of a module that the bundler drops',
      {
        'index.js': `import { a } from 'pkg';\n${handler('a')}`,
        'node_modules/pkg/package.json':
          '{"name":"pkg","type":"module","sideEffects":false,"exports":"./i.js"}',
        'node_modules/pkg/i.js': `export { a } from './a.js'; export { b } from './b.js';\n`,
        'node_modules/pkg/a.js': 'export const a = 1;\n',
        'node_modules/pkg/b.js': 'export const b = crypto.randomUUID();\n',
      },
    ],
  ];

  it.each(runs)('is no finding after %s', async (_name, files) => {
    expect(await failing(files)).toEqual([]);
  });
});
