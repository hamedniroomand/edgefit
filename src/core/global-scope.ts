import type { ModuleGraph } from '@/resolve/graph.ts';

import type { Script } from './scripts.ts';

/**
 * The modules that may be evaluated in global scope: the entries, and what they load by a static
 * import, or by a `require()` or `import()` that is not in a function or a branch.
 */
function loadedInGlobalScope(graph: ModuleGraph, scripts: readonly Script[]): Set<string> {
  const loads = new Map(scripts.map(({ file, found }) => [file, found.globalScopeLoads]));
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
 * function does. Its own global scope then may be inside a request, so its calls are not marked.
 * Nor are the calls of a module that the bundler drops.
 */
export function leaveOutRequestLoads(graph: ModuleGraph, scripts: readonly Script[]): void {
  const marked = scripts.filter(({ found }) => found.usages.some(usage => usage.globalScope));
  if (marked.length === 0) {
    return;
  }
  const loaded = loadedInGlobalScope(graph, scripts);
  for (const { file, found } of marked) {
    if (!loaded.has(file) || graph.modules.get(file)?.dropped === true) {
      for (const usage of found.usages) {
        delete usage.globalScope;
      }
    }
  }
}
