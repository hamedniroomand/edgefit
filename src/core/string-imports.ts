import type { HeldGuards } from '@/extract/guard-stack.ts';
import type { ExtractedModule } from '@/extract/index.ts';
import type { RequiredList } from '@/extract/scope.ts';
import type { ModuleGraph } from '@/resolve/graph.ts';

type Source = { file: string; name: string };

/** The file that a static import of `specifier` in `file` goes to. */
function targetOf(graph: ModuleGraph, file: string, specifier: string): string | undefined {
  return graph.modules
    .get(file)
    ?.links.find(link => link.original === specifier && link.kind === 'import-statement')?.path;
}

/** Where `source` is re-exported from: `export { x } from`, or an import that is exported. */
function reexportedFrom(
  graph: ModuleGraph,
  modules: ReadonlyMap<string, ExtractedModule>,
  source: Source,
): Source | undefined {
  const shape = modules.get(source.file)?.shape;
  const exported = shape?.exports.get(source.name);
  const from: { specifier: string; imported: string } | undefined =
    exported !== undefined && 'local' in exported ? shape?.imports.get(exported.local) : exported;
  const file = from === undefined ? undefined : targetOf(graph, source.file, from.specifier);
  return from === undefined || file === undefined ? undefined : { file, name: from.imported };
}

type Exported<TValue> = (module: ExtractedModule) => ReadonlyMap<string, TValue>;

/** The value that a file exports under a name, through any re-export of the name. */
function valueOf<TValue>(
  graph: ModuleGraph,
  modules: ReadonlyMap<string, ExtractedModule>,
  start: Source,
  exported: Exported<TValue>,
): TValue | undefined {
  const seen = new Set<string>();
  for (
    let source: Source | undefined = start;
    source !== undefined && !seen.has(`${source.file}\0${source.name}`);
    source = reexportedFrom(graph, modules, source)
  ) {
    seen.add(`${source.file}\0${source.name}`);
    const module = modules.get(source.file);
    const value = module === undefined ? undefined : exported(module).get(source.name);
    if (value !== undefined) {
      return value;
    }
  }
  return undefined;
}

/** For each importing file: the local names that stand for a value which another file of the graph exports. */
function followExports<TValue>(
  graph: ModuleGraph,
  modules: ReadonlyMap<string, ExtractedModule>,
  exported: Exported<TValue>,
): Map<string, Map<string, TValue>> {
  const seeds = new Map<string, Map<string, TValue>>();
  for (const [file, { shape }] of modules) {
    for (const [local, { specifier, imported }] of shape?.imports ?? []) {
      const target = targetOf(graph, file, specifier);
      const value =
        target === undefined
          ? undefined
          : valueOf(graph, modules, { file: target, name: imported }, exported);
      if (value !== undefined) {
        seeds.set(file, (seeds.get(file) ?? new Map<string, TValue>()).set(local, value));
      }
    }
  }
  return seeds;
}

/**
 * For each importing file: the local names that stand for a plain string which another file of the
 * graph exports under the name. A file reads such a name like a `const` of its own.
 * ponytail: `export * from` is not followed, because the name can come from any of its files. A
 * string that a file builds from an import of its own is not followed, because the first
 * extraction does not know it. Upgrade: run the extraction again until no new string appears.
 */
export const followStrings = (
  graph: ModuleGraph,
  modules: ReadonlyMap<string, ExtractedModule>,
): Map<string, Map<string, string>> => followExports(graph, modules, module => module.strings);

/**
 * For each importing file: the local names that stand for a `const` holding a check which another
 * file of the graph exports. The same limits apply as for strings: `export * from` is not followed,
 * and a check that a file builds from an import of its own is not followed, so that file gives
 * fewer guards, never more.
 */
export const followChecks = (
  graph: ModuleGraph,
  modules: ReadonlyMap<string, ExtractedModule>,
): Map<string, Map<string, HeldGuards>> => followExports(graph, modules, module => module.checks);

/** What `require` of the module at `path` gives as a list, see `exportedList` and `presentSource`. */
function listOf(
  graph: ModuleGraph,
  modules: ReadonlyMap<string, ExtractedModule>,
  path: string,
): RequiredList | undefined {
  const found = modules.get(path);
  if (found?.exportedList !== undefined) return { strings: found.exportedList };
  const from = found?.presentFrom;
  const source =
    from === undefined
      ? undefined
      : graph.modules
          .get(path)
          ?.links.find(link => link.kind === 'require-call' && link.original === from);
  const strings = source === undefined ? undefined : modules.get(source.path)?.exportedList;
  return strings === undefined ? undefined : { strings, present: true };
}

/**
 * For each file: the list that the module of each of its `require` specifiers gives, see
 * `requiredList`. The file reads `require('x')` as that list, or `require('x')()` when the module
 * exports a function that filters a list by presence.
 */
export function followRequiredLists(
  graph: ModuleGraph,
  modules: ReadonlyMap<string, ExtractedModule>,
): Map<string, Map<string, RequiredList>> {
  const result = new Map<string, Map<string, RequiredList>>();
  for (const [file, { links }] of graph.modules) {
    for (const link of links) {
      const list = link.kind === 'require-call' ? listOf(graph, modules, link.path) : undefined;
      if (list !== undefined && link.original !== undefined) {
        const lists = result.get(file) ?? new Map<string, RequiredList>();
        result.set(file, lists.set(link.original, list));
      }
    }
  }
  return result;
}

type Script = { file: string; source: string; found: ExtractedModule };

/** The pattern of `name` as a whole word, so `.name(`, `['name']` and a read that is not a call all match. */
function wordOf(name: string): RegExp {
  return new RegExp(`(?<![\\w$])${name.replaceAll('$', '\\$')}(?![\\w$])`, 'u');
}

/**
 * For each file, the methods of its classes that got a list from their one call, and that another
 * file of the graph also mentions. That file can call the method with another list, so the list is
 * not read. A method of the same name in an unrelated class only keeps the finding as it was.
 */
export function sharedMethods(scripts: readonly Script[]): Map<string, ReadonlySet<string>> {
  const result = new Map<string, ReadonlySet<string>>();
  for (const { file, found } of scripts) {
    const shared = found.listMethods.filter(name => {
      const word = wordOf(name);
      return scripts.some(other => other.file !== file && word.test(other.source));
    });
    if (shared.length > 0) result.set(file, new Set(shared));
  }
  return result;
}
