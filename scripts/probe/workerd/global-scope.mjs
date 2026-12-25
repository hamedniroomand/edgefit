/**
 * The check of the `globalScope` entries: each API is called in the global scope of a Worker of its
 * own, which must then not start. The probe's other calls run in a request, where they work.
 */

const url = `'http://127.0.0.1:1/'`;
const bytes = 'new Uint8Array(4)';
const aesKey = `{ name: 'AES-GCM', length: 256 }, true, ['encrypt']`;

/** Arguments that make each call valid, so it gets as far as the rule of global scope. */
const ARGUMENTS = {
  timeout: '5',
  WebSocket: `'ws://127.0.0.1:1/'`,
  clearInterval: '1',
  clearTimeout: '1',
  connect: `'127.0.0.1:1'`,
  delete: url,
  fetch: url,
  generateKey: aesKey,
  generateKeySync: `'hmac', { length: 128 }`,
  getRandomValues: bytes,
  match: url,
  put: `${url}, new Response('')`,
  pseudoRandomBytes: '4',
  randomBytes: '4',
  randomFillSync: bytes,
  randomInt: '4',
  setImmediate: '() => {}',
  setInterval: '() => {}, 1000',
  setTimeout: '() => {}, 1',
  wait: '1',
};

/** `timers/promises` takes no function, only a delay. */
const PROMISE_ARGUMENTS = { setImmediate: '', setTimeout: '1' };

const constructed = new Set(['*globals*.WebSocket']);

export function globalScopeWorker(api, form) {
  const [module, ...path] = api.split('.');
  const name = path.at(-1) ?? '';
  const promises = module === 'timers/promises' || path[0] === 'promises';
  const args = (promises ? PROMISE_ARGUMENTS[name] : undefined) ?? ARGUMENTS[name] ?? '';
  const specifier = module.includes(':') ? module : `node:${module}`;
  const owner = module === '*globals*' ? 'globalThis' : 'module';
  const load = module === '*globals*' ? '' : `import * as module from '${specifier}';\n`;
  const prefix = `${form === 'await' ? 'await ' : ''}${constructed.has(api) ? 'new ' : ''}`;
  return `${load}${prefix}${owner}.${path.join('.')}(${args});
export default { fetch: () => new Response('started') };
`;
}

/** The message of the error that workerd throws for an operation that global scope does not allow. */
export const globalScopeError = 'within global scope';
