import type { ModuleGraph } from '@/resolve/graph.ts';

import type { Script } from './scripts.ts';

/**
 * The modules that may be evaluated in global scope: the entries, and what they load by a static
 * import, or by a `require()` or `import()` of the given kind, see `moduleLoads`.
 */
function loadedInGlobalScope(
  graph: ModuleGraph,
  scripts: readonly Script[],
  scope: 'global' | 'loading',
): Set<string> {
  const loads = new Map(scripts.map(({ file, found }) => [file, found.moduleLoads?.[scope]]));
  const loaded = new Set(graph.entries);
  // A set visits what is added to it while it is read.
  for (const file of loaded) {
    for (const { path, original, kind } of graph.modules.get(file)?.links ?? []) {
      const conditional = kind === 'require-call' || kind === 'dynamic-import';
      if (!conditional || loads.get(file)?.has(original ?? path) === true) {
        loaded.add(path);
      }
    }
  }
  return loaded;
}

/**
 * A module that is loaded only in a function, such as by `import()` in a handler, runs when the
 * function does. Its own global scope then may be inside a request, so its calls are not marked
 * as calls in global scope, and a call that works only while a module loads runs too late.
 * The calls of a module that the bundler drops never run.
 */
export function leaveOutRequestLoads(graph: ModuleGraph, scripts: readonly Script[]): void {
  const marked = scripts.filter(({ found }) =>
    found.usages.some(usage => usage.globalScope === true || usage.startupCall !== undefined),
  );
  if (marked.length === 0) {
    return;
  }
  const surely = loadedInGlobalScope(graph, scripts, 'global');
  const maybe = loadedInGlobalScope(graph, scripts, 'loading');
  for (const { file, found } of marked) {
    const dropped = graph.modules.get(file)?.dropped === true;
    for (const usage of found.usages) {
      if (dropped || !surely.has(file)) {
        delete usage.globalScope;
      }
      if (usage.startupCall !== undefined && !dropped && !maybe.has(file)) {
        usage.startupCall = 'request';
      }
    }
  }
}
