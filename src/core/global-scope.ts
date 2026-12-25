import type { ModuleGraph } from '@/resolve/graph.ts';

import type { Script } from './scripts.ts';

/** How sure it is that a module is evaluated while the Worker starts, see `loadedIn`. */
type Scope = 'global' | 'loading' | 'package';

/** Whether a `require()` or `import()` of `specifier` in `file` counts for the scope. */
function counts(
  script: Script | undefined,
  file: string,
  specifier: string,
  scope: Scope,
): boolean {
  if (scope === 'package') {
    // The project may call the function of a package as a module loads, and the load is in it.
    const inPackage = file.split('/').includes('node_modules');
    return inPackage || script?.found.moduleLoads?.loading.has(specifier) === true;
  }
  return script?.found.moduleLoads?.[scope].has(specifier) === true;
}

/**
 * The modules that are evaluated while the Worker starts: the entries, and what they load by a
 * static import, or by a `require()` or `import()`. For `global` it is one that surely runs then,
 * for `loading` one that may, see `moduleLoads`, and for `package` also one in a package's function.
 */
function loadedIn(graph: ModuleGraph, scripts: readonly Script[], scope: Scope): Set<string> {
  const byFile = new Map(scripts.map(script => [script.file, script]));
  const loaded = new Set(graph.entries);
  // A set visits what is added to it while it is read.
  for (const file of loaded) {
    for (const { path, original, kind } of graph.modules.get(file)?.links ?? []) {
      const conditional = kind === 'require-call' || kind === 'dynamic-import';
      if (!conditional || counts(byFile.get(file), file, original ?? path, scope)) {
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
 * When only a function of a package loads it, the project decides when that is.
 * The calls of a module that the bundler drops never run.
 */
export function leaveOutRequestLoads(graph: ModuleGraph, scripts: readonly Script[]): void {
  const marked = scripts.filter(({ found }) =>
    found.usages.some(usage => usage.globalScope === true || usage.startupCall !== undefined),
  );
  if (marked.length === 0) {
    return;
  }
  const surely = loadedIn(graph, scripts, 'global');
  const maybe = loadedIn(graph, scripts, 'loading');
  const byPackage = loadedIn(graph, scripts, 'package');
  for (const { file, found } of marked) {
    const dropped = graph.modules.get(file)?.dropped === true;
    for (const usage of found.usages) {
      if (dropped || !surely.has(file)) {
        delete usage.globalScope;
      }
      if (dropped) {
        delete usage.startupCall;
      } else if (usage.startupCall !== undefined && !maybe.has(file)) {
        usage.startupCall = byPackage.has(file) ? 'function' : 'request';
      }
    }
  }
}
