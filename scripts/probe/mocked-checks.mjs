import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * One targeted check per curated `mocked` entry. Each reports `implemented` when the API now does
 * its job, `noop` while it still does nothing, and `inconclusive` when it throws. `load` imports
 * a `node:` module by name, so a test can substitute a fake.
 */
const tick = () => new Promise(resolve => setTimeout(resolve));

function inTimer(read) {
  return new Promise(resolve => setTimeout(() => resolve(read())));
}

const verdict = works => (works ? 'implemented' : 'noop');

async function inspectorUrl(inspector) {
  inspector.open(0, '127.0.0.1');
  try {
    return verdict(typeof inspector.url() === 'string');
  } finally {
    inspector.close();
  }
}

const hooksSource = `export async function resolve(specifier, context, next) {
  if (specifier === 'probe:edgefit') {
    return { url: 'data:text/javascript,export default 1', shortCircuit: true };
  }
  return next(specifier, context);
}`;

export const mockedChecks = {
  async 'async_hooks.createHook'(load) {
    const { createHook } = await load('async_hooks');
    // Only a timer created while the hook is enabled counts. A tick that earlier work queued can
    // reach init inside the window, and Bun delivers init for ticks but calls no other hook.
    const timers = new Set();
    let wrapped = false;
    const hook = createHook({
      init(asyncId, type) {
        if (type === 'Timeout') timers.add(asyncId);
      },
      before(asyncId) {
        if (timers.has(asyncId)) wrapped = true;
      },
    }).enable();
    await tick();
    hook.disable();
    return verdict(wrapped);
  },
  // Each check compares two values that the probe makes itself, so state that earlier probe steps
  // left, or a constant that a stub returns, never counts.
  async 'async_hooks.executionAsyncId'(load) {
    const hooks = await load('async_hooks');
    const first = await inTimer(() => hooks.executionAsyncId());
    const second = await inTimer(() => hooks.executionAsyncId());
    return verdict(first !== second);
  },
  async 'async_hooks.triggerAsyncId'(load) {
    const hooks = await load('async_hooks');
    // The trigger of a nested timer is the outer timer, a new one each time.
    const first = await inTimer(() => inTimer(() => hooks.triggerAsyncId()));
    const second = await inTimer(() => inTimer(() => hooks.triggerAsyncId()));
    return verdict(first !== second);
  },
  async 'async_hooks.executionAsyncResource'(load) {
    const hooks = await load('async_hooks');
    // Inside a timer callback, the resource is the timer itself.
    return verdict(
      await new Promise(resolve => {
        const timer = setTimeout(() => resolve(hooks.executionAsyncResource() === timer));
      }),
    );
  },
  'inspector.url': async load => inspectorUrl(await load('inspector')),
  'inspector/promises.url': async load => inspectorUrl(await load('inspector/promises')),
  async 'module.register'(load) {
    const { register } = await load('module');
    register(`data:text/javascript,${encodeURIComponent(hooksSource)}`);
    try {
      // Built at runtime so a bundler or test runner does not rewrite the import.
      await new Function('specifier', 'return import(specifier)')('probe:edgefit');
      return 'implemented';
    } catch {
      return 'noop';
    }
  },
  async 'module.syncBuiltinESMExports'(load) {
    const { createRequire, syncBuiltinESMExports } = await load('module');
    const commonJs = createRequire(import.meta.url)('node:fs');
    const original = commonJs.readFileSync;
    const marker = () => {};
    commonJs.readFileSync = marker;
    try {
      syncBuiltinESMExports();
      return verdict((await import('node:fs')).readFileSync === marker);
    } finally {
      commonJs.readFileSync = original;
      syncBuiltinESMExports();
    }
  },
  async 'process.getActiveResourcesInfo'(load) {
    const process = await load('process');
    const timeouts = () => process.getActiveResourcesInfo().filter(type => type === 'Timeout');
    const before = timeouts().length;
    const timer = setTimeout(() => {}, 1000);
    try {
      return verdict(timeouts().length > before);
    } finally {
      clearTimeout(timer);
    }
  },
  async 'process._getActiveHandles'(load) {
    const [process, net] = await Promise.all([load('process'), load('net')]);
    const server = net.createServer().listen(0, '127.0.0.1');
    try {
      await new Promise((resolve, reject) => {
        server.once('listening', resolve);
        server.once('error', reject);
      });
      return verdict(process._getActiveHandles().includes(server));
    } finally {
      server.close();
    }
  },
  async 'process._getActiveRequests'(load) {
    const [process, fs] = await Promise.all([load('process'), load('fs')]);
    const before = process._getActiveRequests().length;
    const pending = new Promise(resolve => fs.stat('.', resolve));
    const active = process._getActiveRequests().length;
    await pending;
    return verdict(active > before);
  },
  async 'process.setSourceMapsEnabled'(load) {
    const process = await load('process');
    process.setSourceMapsEnabled(false);
    try {
      return verdict(process.sourceMapsEnabled === false);
    } finally {
      process.setSourceMapsEnabled(true);
    }
  },
  async 'test.run'(load) {
    const { run } = await load('test');
    const directory = await mkdtemp(path.join(tmpdir(), 'edgefit-probe-'));
    const file = path.join(directory, 'probe.test.mjs');
    await writeFile(file, "import test from 'node:test';\ntest('probe', () => {});\n");
    try {
      for await (const event of run({ files: [file] })) {
        if (event.type === 'test:pass') return 'implemented';
      }
      return 'noop';
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  },
  async 'v8.setFlagsFromString'(load) {
    const [v8, vm] = await Promise.all([load('v8'), load('vm')]);
    v8.setFlagsFromString('--expose-gc');
    try {
      return verdict(typeof vm.runInNewContext('gc') === 'function');
    } catch {
      return 'noop';
    }
  },
};

export const loadNodeModule = async name => {
  const namespace = await import(/* @vite-ignore */ `node:${name}`);
  return namespace.default ?? namespace;
};

/** Runs the checks for the given APIs; a check that throws is `inconclusive`. */
export async function runMockedChecks(apis, load = loadNodeModule) {
  const outcomes = {};
  for (const api of apis) {
    try {
      outcomes[api] = await mockedChecks[api](load);
    } catch {
      outcomes[api] = 'inconclusive';
    }
  }
  return outcomes;
}
