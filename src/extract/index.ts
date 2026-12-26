import { collectShape } from '@/trace/shape.ts';
import type { ModuleShape } from '@/trace/shape.ts';

import { findAssigned, findAssignedOptions, markHandledGlobals } from './assigned.ts';
import { findFunctions } from './call-keys.ts';
import { findImportWrappers } from './import-wrappers.ts';
import { isTypeScript, parse } from './parse.ts';
import { exportedLists } from './present-lists.ts';
import { findSuppliedLoads } from './supplied-loads.ts';
import { typeOnlyImports, typeOnlySources } from './type-only-imports.ts';
import { moduleLoads, UsageCollector } from './usage-collector.ts';
import type { GlobalScopeData } from './usage-collector.ts';
import { Walker } from './walker.ts';

export { isTypeScript, parse } from './parse.ts';

export interface ExtractOptions {
  /** Global names worth tracking, such as `process` and `Buffer`. */
  globals: ReadonlySet<string>;
  imported?: boolean;
  /** What `process.env.NODE_ENV` is replaced with, or `undefined` when it is not fixed. */
  nodeEnv: string | undefined;
  /** The `define` of the target's bundler config, without what `nodeEnv` covers. */
  define?: Readonly<Record<string, string>> | undefined;
  /** The specifiers of the file that the `alias` of the bundler config replaces. */
  aliased?: ReadonlySet<string>;
  /** Also split the module into the pieces that run on load and the pieces that wait to be used. */
  shape?: boolean;
  /** The target's platform stubs out a Node.js module it lacks, so only reading from one fails. */
  lazyNodeImports?: boolean;
  /** The bundler keeps imports that nothing uses as a value: `verbatimModuleSyntax` is on. */
  keepUnusedImports?: boolean;
  /** Specifiers of the file that resolve to a native addon, as written in the source, with the name to show. */
  nativeSpecifiers?: ReadonlyMap<string, string>;
  /** Specifiers of the file that lead to a file or an empty module, so no runtime provides them. */
  bundled?: ReadonlySet<string>;
  /** The URL that each specifier of the file which the bundler keeps out leads to. */
  urls?: ReadonlyMap<string, string>;
  /** Specifiers of the file that fail the target's build. */
  broken?: ReadonlySet<string>;
  /** Imported local names that another module of the graph exports as a Node.js module. */
  importedModules?: UsageCollector['importedModules'];
  /** Imported local names that another module of the graph exports as a plain string. */
  importedStrings?: ReadonlyMap<string, string>;
  /** Imported local names that another module of the graph exports as a `const` holding a check. */
  importedChecks?: UsageCollector['importedChecks'];
  /** The options that the data names as a path, such as `auth.lock`. The file lists each one that it sets. */
  optionPaths?: readonly string[];
  /** The tracked globals that only a read at load fails, such as `document` on a server runtime. */
  loadOnlyGlobals?: ReadonlySet<string>;
  /** What the target says about calls in global scope. Without it, no call is marked. */
  globalScope?: GlobalScopeData;
  /** The methods of a class that another file of the graph mentions, so their calls are not all in this file. */
  sharedMethods?: ReadonlySet<string>;
  /** The list of strings that the module of each `require` specifier of the file exports. */
  requiredLists?: Walker['scope']['required'];
}

export interface ExtractedModule {
  usages: UsageCollector['usages'];
  /** Where each usage was found in the source. */
  offsets: number[];
  /** The URLs that a load in the file names, also one in code that never runs. */
  seenUrls?: UsageCollector['seenUrls'];
  /** Set when `shape` was asked for and the file could be parsed. */
  shape: ModuleShape | undefined;
  /** The exports that are a Node.js module, by exported name, with where the export is written. */
  /** The names of the options this file sets to a value that is not `false`, `0`, `null`, `undefined` or `''`, and the paths of the data that it sets. */
  optionsSet: readonly string[];
  aliases: UsageCollector['aliases'];
  /** The exports that are a plain string, by exported name. */
  strings: ReadonlyMap<string, string>;
  /** The exports that are a `const` holding a check, by exported name. */
  checks: UsageCollector['importedChecks'];
  /** The methods of a class that got a list of strings from their one call, see `findCallLists`. */
  listMethods: readonly string[];
  /** The strings of `module.exports = ['a', 'b']`, see `exportedLists`. */
  exportedList?: readonly string[];
  /** The module of the list that the function of `module.exports` filters, see `presentSource`. */
  presentFrom?: string;
  /** With `globalScope`, the specifiers that the file loads with its global scope, see `moduleLoads`. */
  moduleLoads?: ReturnType<typeof moduleLoads>;
}

function finish(
  collector: UsageCollector,
  shape?: ModuleShape,
  optionsSet: readonly string[] = [],
  listMethods: readonly string[] = [],
): ExtractedModule {
  const { usages, offsets, aliases, strings, checks, seenUrls } = collector;
  return { usages, offsets, aliases, strings, checks, seenUrls, optionsSet, shape, listMethods };
}

type Body = Parameters<typeof exportedLists>[0];

/** The imports that the compiler drops: only a TypeScript compiler drops one whose names are not used as values. */
function droppedImports(file: string, body: Body, keepUnused: boolean): ReadonlySet<string> {
  return keepUnused || !isTypeScript(file) ? new Set<string>() : typeOnlyImports(body);
}

/**
 * Marks the URLs of the lines that the compiler removes as seen, so they are not reported as loads
 * that were not found. With `verbatimModuleSyntax` a line may stay, so nothing is marked there.
 */
function markRemovedUrls(
  collector: UsageCollector,
  body: Body,
  dropped: ReadonlySet<string>,
  options: ExtractOptions,
): void {
  if (options.keepUnusedImports === true) return;
  for (const specifier of typeOnlySources(body, dropped)) {
    const url = collector.urls.get(specifier);
    if (url !== undefined) collector.seenUrls.add(url);
  }
}

/** The globals to follow: those of the target's data, and those that only fail by the place of a call. */
function trackedGlobals({ globals, globalScope }: ExtractOptions): ReadonlySet<string> {
  return globalScope === undefined ? globals : new Set([...globals, ...globalScope.globals]);
}

function collectorFor(file: string, source: string, options: ExtractOptions): UsageCollector {
  const lazy = options.lazyNodeImports === true;
  return new UsageCollector(file, source, lazy, options.nativeSpecifiers, options);
}

/** What a file that cannot be read gives: one finding that says why, so the file is not passed over in silence. */
function unread(collector: UsageCollector, reason: string, offset = 0): ExtractedModule {
  collector.dynamic(
    undefined,
    '<unparsed file>',
    `the file could not be parsed: ${reason}`,
    offset,
  );
  return finish(collector);
}

function readModule(file: string, source: string, options: ExtractOptions): ExtractedModule {
  const collector = collectorFor(file, source, options);
  const result = parse(file, source, options);
  const [error] = result.errors;
  if (error !== undefined && result.program.body.length === 0) {
    return unread(collector, error.message, error.labels[0]?.start);
  }
  const { body } = result.program;
  const dropped = droppedImports(file, body, options.keepUnusedImports === true);
  markRemovedUrls(collector, body, dropped, options);
  const { functions, named, callKeys, callLists } = findFunctions(body, options.sharedMethods);
  collector.readNames = new Set(named.keys());
  const walker = new Walker(
    collector,
    trackedGlobals(options),
    options.nodeEnv,
    dropped,
    findAssigned(body),
    findImportWrappers(body),
    functions,
    findSuppliedLoads(body, functions),
    { keys: callKeys, lists: callLists.lists },
    options.imported,
  );
  if (options.requiredLists !== undefined) walker.scope.required = options.requiredLists;
  walker.visit(result.program);
  collector.omitMainFunctions(body, functions, walker.mainOnlyNodes);
  collector.guardFunctions(body, named, walker.functionReads);
  markHandledGlobals(collector.usages, result.program, collector.setAnywhere);
  const shape =
    options.shape === true ? collectShape(body, result.module.hasModuleSyntax, dropped) : undefined;
  const found = finish(collector, shape, findAssignedOptions(body, options.optionPaths));
  const loads = options.globalScope && { moduleLoads: moduleLoads(result.program) };
  return { ...found, ...loads, listMethods: callLists.names, ...exportedLists(body, walker.scope) };
}

/** Parses a file and returns every runtime API use in it, and where each one is. */
export function extractModule(
  file: string,
  source: string,
  options: ExtractOptions,
): ExtractedModule {
  try {
    return readModule(file, source, options);
  } catch (error) {
    // Some walks call themselves once for each level, such as that of a long chain of calls.
    if (!(error instanceof RangeError && error.message.includes('call stack'))) {
      throw error;
    }
    return unread(collectorFor(file, source, options), 'its code is nested too deeply');
  }
}

/** Parses a file and returns every runtime API use in it. */
export function extractUsages(
  file: string,
  source: string,
  options: ExtractOptions,
): UsageCollector['usages'] {
  return extractModule(file, source, options).usages;
}
