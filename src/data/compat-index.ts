import type { ApiRef } from '@/types.ts';

import { child, compare, subtreeHasProblems } from './dump.ts';
import type { Dump, GlobalScope, LookupResult, Startup } from './dump.ts';
import type { CompatEntry, CompatTree } from './providers/provider.ts';

function entryKey(module: string, path: readonly string[]): string {
  return [module, ...path].join('.');
}

/** A default import of a built-in is the module itself, so `fs.default.watch` is `fs.watch`. */
export function memberPath(api: ApiRef): string[] {
  return api.module !== '*globals*' && api.path[0] === 'default' ? api.path.slice(1) : api.path;
}

function toResult(entry: CompatEntry): LookupResult {
  return {
    status: entry.status,
    note: entry.note,
    source: entry.source.url,
    category: entry.category,
    // A Web API the data lists as missing is missing, not stubbed.
    ...(entry.absent === true || entry.category === 'web' ? { absent: true as const } : {}),
    ...(entry.loadOnly === undefined ? {} : { loadOnly: entry.loadOnly }),
    ...(entry.options === undefined ? {} : { options: entry.options }),
  };
}

function entryMap(entries: readonly CompatEntry[]): Map<string, CompatEntry> {
  return new Map(entries.map(entry => [entryKey(entry.module, entry.path), entry]));
}

/** The entry for the API or its closest ancestor. An `exact` ancestor says nothing about the API. */
function findEntry(
  entries: ReadonlyMap<string, CompatEntry>,
  module: string,
  path: readonly string[],
): CompatEntry | undefined {
  for (let length = path.length; length >= 0; length -= 1) {
    const entry = entries.get(entryKey(module, path.slice(0, length)));
    if (entry !== undefined && (entry.exact !== true || length === path.length)) {
      return entry;
    }
  }
  return undefined;
}

function inDump(dump: Dump, module: string, path: readonly string[]): boolean {
  let node = Object.hasOwn(dump, module) ? dump[module] : undefined;
  for (const segment of path) {
    node = child(node, segment);
  }
  return node !== undefined;
}

function isBelow(entry: CompatEntry, module: string, path: readonly string[]): boolean {
  return (
    entry.module === module &&
    entry.path.length > path.length &&
    path.every((segment, index) => entry.path[index] === segment)
  );
}

/** The result of a member that the dump does not list: the problem of its parent, if any. */
function belowParent(parent: LookupResult): LookupResult | undefined {
  return parent.status === 'supported'
    ? undefined
    : { ...parent, note: `is below an API that ${String(parent.note)}` };
}

/**
 * Compatibility of one target: curated entries first, then the tree, then fallback entries for
 * APIs the tree does not describe. An entry applies to its API and everything below it, unless it
 * is `exact`, and the most specific entry wins.
 */
export class CompatIndex {
  readonly #tree: CompatTree;
  readonly #entries: Map<string, CompatEntry>;
  readonly #fallback: Map<string, CompatEntry>;
  /** The APIs that fail in global scope. They add to a result and replace nothing. */
  readonly #globalScope: Map<string, GlobalScope>;
  /** The calls that work only while the module loads. They add to a result and replace nothing. */
  readonly #startup: Map<string, Startup>;
  readonly #problemsBelow = new Map<string, boolean>();

  public constructor(
    tree: CompatTree,
    entries: readonly CompatEntry[] = [],
    fallback: readonly CompatEntry[] = [],
  ) {
    this.#tree = tree;
    this.#entries = entryMap(
      entries.filter(entry => entry.globalScope === undefined && entry.startup === undefined),
    );
    this.#startup = new Map(
      entries.flatMap(({ module, path, startup: gate, status, note = '', source }) =>
        gate === undefined || (status !== 'unsupported' && status !== 'mismatch')
          ? []
          : [[entryKey(module, path), { status, gate, note, source: source.url }] as const],
      ),
    );
    this.#globalScope = new Map(
      entries.flatMap(({ module, path, globalScope: form, note = '', source }) =>
        form === undefined
          ? []
          : [[entryKey(module, path), { form, note, source: source.url }] as const],
      ),
    );
    this.#fallback = entryMap(fallback);
  }

  public globalNames(): string[] {
    const globals = this.#tree.baseline['*globals*'];
    const treeNames =
      typeof globals === 'object' ? Object.keys(globals).filter(key => key !== '*self*') : [];
    const fallbackNames = [...this.#fallback.values()].flatMap(entry =>
      entry.module === '*globals*' ? entry.path.slice(0, 1) : [],
    );
    return [...new Set([...treeNames, ...fallbackNames])];
  }

  /**
   * The globals that only a curated entry says the target lacks, and that only a read at load fails,
   * such as `document`. The tree and the web API data do not list them, so `globalNames` has no name
   * for them.
   */
  public curatedLoadOnlyGlobals(): string[] {
    return [...this.#entries.values()].flatMap(entry =>
      entry.module === '*globals*' && entry.loadOnly !== undefined ? entry.path.slice(0, 1) : [],
    );
  }

  /**
   * The globals that hold an API which fails by the place of its call: `setTimeout` in global
   * scope, `eval` in a request.
   */
  public calledGlobals(): string[] {
    return [...this.#globalScope.keys(), ...this.#startup.keys()].flatMap(key => {
      const [module, name] = key.split('.');
      return module === '*globals*' && name !== undefined ? [name] : [];
    });
  }

  public lookup(api: ApiRef): LookupResult {
    const result = this.#lookupSupport(api);
    const key = entryKey(api.module, memberPath(api));
    const globalScope = this.#globalScope.get(key);
    const startup = this.#startup.get(key);
    return {
      ...result,
      ...(globalScope === undefined ? {} : { globalScope }),
      ...(startup === undefined ? {} : { startup }),
    };
  }

  /** Whether the target has the API and it works, apart from where it is called. */
  #lookupSupport(api: ApiRef): LookupResult {
    const path = memberPath(api);
    const entry = findEntry(this.#entries, api.module, path);
    if (entry !== undefined) {
      return toResult(entry);
    }
    const tree = this.#lookupTree(api.module, path);
    if (tree !== undefined && !tree.unlisted) {
      return tree.result;
    }
    const fallback = this.#fallbackFor(api.module, path);
    if (fallback !== undefined) {
      return toResult(fallback);
    }
    if (tree !== undefined) {
      return tree.result;
    }
    return { status: Object.hasOwn(this.#tree.baseline, api.module) ? 'supported' : 'uncovered' };
  }

  /**
   * Whether anything at or below this API is unsupported, mocked or mismatched. An entry with
   * `options` counts only with `withOptions`. A dynamic read shows no option, so the entry gives it
   * no finding. But a global with such an entry must be tracked, so that its calls are checked.
   */
  public hasProblemsBelow(api: ApiRef, withOptions = false): boolean {
    const path = memberPath(api);
    const cacheKey = `${String(withOptions)} ${entryKey(api.module, path)}`;
    let result = this.#problemsBelow.get(cacheKey);
    if (result === undefined) {
      result = this.#computeProblemsBelow(api.module, path, withOptions);
      this.#problemsBelow.set(cacheKey, result);
    }
    return result;
  }

  /**
   * The tree's result, or `undefined` where it has nothing to compare: a module that the dump
   * does not have, or a member that the dump does not list below a parent that the target supports.
   */
  #lookupTree(
    module: string,
    path: readonly string[],
  ): { result: LookupResult; unlisted: boolean } | undefined {
    const { baseline, runtime } = this.#tree;
    if (!Object.hasOwn(baseline, module)) {
      return undefined;
    }
    let base = baseline[module];
    let target = child(runtime, module);
    for (const segment of path) {
      // The dump stops at leaves and at a depth limit. It also leaves out a member that Node lacks
      // and an inherited member such as `toString`. Such a member shares the problem of its
      // parent. A fallback entry for an unlisted member is more specific, so it wins.
      if (typeof base !== 'object' || !Object.hasOwn(base, segment)) {
        const result = belowParent(compare(base, target));
        return result === undefined ? undefined : { result, unlisted: typeof base === 'object' };
      }
      base = base[segment];
      target = child(target, segment);
    }
    return { result: compare(base, target), unlisted: false };
  }

  /**
   * The most specific fallback entry, unless it applies to an API the tree describes: the tree
   * was read from the runtime itself, so its results win.
   */
  #fallbackFor(module: string, path: readonly string[]): CompatEntry | undefined {
    const entry = findEntry(this.#fallback, module, path);
    return entry !== undefined && this.#fallbackApplies(entry) ? entry : undefined;
  }

  #fallbackApplies(entry: CompatEntry): boolean {
    return !inDump(this.#tree.baseline, entry.module, entry.path);
  }

  #fallbackHasProblems(module: string, path: readonly string[]): boolean {
    // A curated entry between `path` and a fallback entry wins in `lookup`, so that entry does not apply.
    const below = [...this.#fallback.values()].filter(
      entry =>
        isBelow(entry, module, path) &&
        this.#fallbackApplies(entry) &&
        findEntry(this.#entries, entry.module, entry.path) === undefined,
    );
    return [this.#fallbackFor(module, path), ...below].some(
      entry => entry !== undefined && entry.status !== 'supported',
    );
  }

  #computeProblemsBelow(module: string, path: readonly string[], withOptions: boolean): boolean {
    const isProblem = (entry: CompatEntry): boolean =>
      entry.status !== 'supported' && (withOptions || entry.options === undefined);
    const entry = findEntry(this.#entries, module, path);
    if (
      (entry !== undefined && isProblem(entry)) ||
      [...this.#entries.values()].some(below => isProblem(below) && isBelow(below, module, path))
    ) {
      return true;
    }
    if (entry !== undefined && entry.exact !== true) {
      // Curated as supported or for some options only, and nothing below it says otherwise.
      return false;
    }
    // An `exact` entry describes nothing below it, so the tree decides what is there.
    return this.#treeHasProblems(module, path) || this.#fallbackHasProblems(module, path);
  }

  #treeHasProblems(module: string, path: readonly string[]): boolean {
    const { baseline, runtime } = this.#tree;
    if (!Object.hasOwn(baseline, module)) {
      return true;
    }
    let base = baseline[module];
    let target = child(runtime, module);
    for (const segment of path) {
      if (typeof base !== 'object') {
        return compare(base, target).status !== 'supported';
      }
      base = child(base, segment);
      target = child(target, segment);
    }
    // A curated entry decides its API and everything below it, so the tree there is not read.
    return subtreeHasProblems(base, target, below =>
      this.#entries.has(entryKey(module, [...path, ...below])),
    );
  }
}
