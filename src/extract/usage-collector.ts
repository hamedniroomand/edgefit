import type { Class, Node } from 'oxc-parser';

import { displayApi } from '@/data/builtins.ts';
import type { ApiRef, Location, PassedKey, Usage } from '@/types.ts';

import type { ComputedKey } from './chain.ts';
import {
  callMarks,
  globalScopeMarks,
  isOnlyCalls,
  runsAtLoad,
  startupApi,
  startupCallOf,
} from './global-scope.ts';
import type { Call, GlobalScopeData } from './global-scope.ts';
import { codeOf, functionGuards } from './guarded-functions.ts';
import type { LocalFunction } from './local-functions.ts';
import { omitMainFunctions } from './main-only.ts';
import { isBareGlobal, isPromiseApi, normalizeRef } from './refs.ts';
import { addGuards, conditionsOf, GuardStack, loadUsage } from './usage-conditions.ts';
import type { Guard, HeldGuards } from './usage-conditions.ts';

export { moduleLoads } from './global-scope.ts';
export type { GlobalScopeData } from './global-scope.ts';

/** Adds the keys of a call to its usage. A name imported once may be called more than once. */
export function addPassedKeys(usage: Usage, keys: readonly PassedKey[]): void {
  const all = [...(usage.passedKeys ?? []), ...keys];
  usage.passedKeys = all.filter(
    (passed, index) =>
      all.findIndex(other => other.key === passed.key && other.value === passed.value) === index,
  );
}

export class UsageCollector {
  public readonly omitMainFunctions = (
    body: readonly Node[],
    functions: ReadonlyMap<string, LocalFunction>,
    dead: ReadonlySet<Node>,
  ): void => {
    omitMainFunctions(body, functions, dead, this);
  };

  /** Adds the guards that hold whenever a local function or class instance runs, to its usages. */
  public readonly guardFunctions = (
    body: readonly Node[],
    functions: ReadonlyMap<string, LocalFunction | Class>,
    seen: ReadonlyMap<number, readonly Guard[]>,
  ): void => {
    for (const [fn, guards] of functionGuards(body, functions, seen)) {
      const parts = codeOf(fn);
      this.guards.within(guards, () => {
        for (let index = this.offsets.length - 1; index >= 0; index -= 1) {
          const offset = this.offsets[index] ?? -1;
          const usage = this.usages[index];
          const inside = parts.some(part => offset >= part.start && offset < part.end);
          if (usage === undefined || !inside) continue;
          if (this.guards.dead()) {
            this.offsets.splice(index, 1);
            this.usages.splice(index, 1);
          } else {
            addGuards(usage, this.guards);
          }
        }
      });
    }
  };

  /** The names of the local functions and classes, whose reads the walker records with their guards. */
  public readNames: ReadonlySet<string> = new Set();
  public readonly usages: Usage[] = [];
  /** Where each usage was found in the source, in the order of `usages`. */
  public readonly offsets: number[] = [];
  /** The APIs known to exist at the point being visited. */
  public readonly guards = new GuardStack();
  /** Importing a Node.js module is not a use of it: only what is read from it is. */
  public readonly lazyNodeImports: boolean;
  /** What the module exports that is a Node.js module of its own, by exported name. */
  public readonly aliases = new Map<string, { ref: ApiRef; offset: number }>();
  /** What the module exports that is a plain string, by exported name. */
  public readonly strings = new Map<string, string>();
  /** Imported local names that another module of the graph exports as a plain string. */
  public readonly importedStrings: ReadonlyMap<string, string>;
  /** What the module exports that is a `const` holding a check, by exported name. */
  public readonly checks = new Map<string, HeldGuards>();
  /** Imported local names that another module of the graph exports as a `const` holding a check. */
  public readonly importedChecks: ReadonlyMap<string, HeldGuards>;
  /** Imported local names that another module of the graph exports as a Node.js module. */
  public readonly importedModules: ReadonlyMap<string, ApiRef>;
  /** The tracked globals that only a read at load fails. */
  public readonly loadOnlyGlobals: ReadonlySet<string>;
  /** What the target says about calls in global scope. */
  readonly #globalScope: GlobalScopeData | undefined;
  /** The names that the file has set on the global object so far, such as `globalThis.document = {}`. */
  public readonly written = new Set<string>();
  /** Every name that the file sets on the global object, also in a function. */
  public readonly setAnywhere = new Set<string>();
  /** The ancestors of the node that the walker visits, from the program down. The walker sets it. */
  public stack: readonly Node[] = [];
  /** See `ExtractOptions.bundled` and `ExtractOptions.broken`. */
  public readonly bundled: ReadonlySet<string>;
  public readonly broken: ReadonlySet<string>;
  /** See `ExtractOptions.urls` and `ExtractedModule.seenUrls`. */
  public readonly urls: ReadonlyMap<string, string>;
  public readonly seenUrls = new Set<string>();
  /** How many default values of a pattern are around the visit. A default may not be used. */
  public defaults = 0;
  /** Specifiers that resolve to a native addon. */
  readonly #nativeSpecifiers: ReadonlyMap<string, string>;
  readonly #file: string;
  readonly #source: string;
  readonly #lineStarts: number[] = [0];

  public constructor(
    file: string,
    source: string,
    lazyNodeImports = false,
    nativeSpecifiers: ReadonlyMap<string, string> = new Map(),
    imported: Partial<
      Pick<
        UsageCollector,
        | 'importedModules'
        | 'importedStrings'
        | 'importedChecks'
        | 'loadOnlyGlobals'
        | 'bundled'
        | 'broken'
        | 'urls'
      >
    > & { globalScope?: GlobalScopeData } = {},
  ) {
    this.importedModules = imported.importedModules ?? new Map();
    this.importedStrings = imported.importedStrings ?? new Map();
    this.importedChecks = imported.importedChecks ?? new Map();
    this.loadOnlyGlobals = imported.loadOnlyGlobals ?? new Set();
    this.bundled = imported.bundled ?? new Set();
    this.broken = imported.broken ?? new Set();
    this.urls = imported.urls ?? new Map();
    this.#globalScope = imported.globalScope;
    this.#file = file;
    this.#source = source;
    this.#nativeSpecifiers = nativeSpecifiers;
    this.lazyNodeImports = lazyNodeImports;
    for (let index = source.indexOf('\n'); index !== -1; index = source.indexOf('\n', index + 1)) {
      this.#lineStarts.push(index + 1);
    }
  }

  public location(offset: number): Location {
    let low = 0;
    let high = this.#lineStarts.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if ((this.#lineStarts[middle] ?? 0) <= offset) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }
    return { file: this.#file, line: low + 1, column: offset - (this.#lineStarts[low] ?? 0) + 1 };
  }

  /**
   * `key` is the name that holds the key of a computed read, which a check of the same read guards.
   * Gives the usage it records, so the keys of a later call can be added to it.
   */
  public api(
    ref: ApiRef,
    offset: number,
    awaited = false,
    key?: ComputedKey,
    call?: Call,
  ): Usage | undefined {
    if (this.guards.dead()) {
      return undefined;
    }
    // A module as a whole is never read in this mode, so it is not a use that can fail.
    if (this.lazyNodeImports && ref.module !== '*globals*' && ref.path.length === 0) {
      return undefined;
    }
    const api = startupApi(this.#globalScope, normalizeRef(ref));
    const marks = callMarks(this.#globalScope, api, call, this);
    if (marks === undefined) {
      return undefined;
    }
    const guarded = this.guards.covers(api, key);
    // A rejected promise that nothing awaits is not an error of the `try`.
    const caught = this.guards.isCaught() && (awaited || !isPromiseApi(api));
    const afterLoad = api.path.length > 0 && this.guards.afterLoad(api);
    const name = api.path[0] ?? '';
    const loadOnly = api.module === '*globals*' && this.loadOnlyGlobals.has(name);
    // A file that sets the global itself may have defined it before this read.
    const atLoad = loadOnly && !this.written.has(name) && runsAtLoad(this.stack);
    const usage: Usage = {
      kind: 'api',
      api,
      display: displayApi(api.module, api.path),
      location: this.location(offset),
      ...(guarded ? { guarded: true as const } : {}),
      ...(caught ? { caught: true as const } : {}),
      ...(afterLoad ? { afterLoad: true as const } : {}),
      ...(atLoad ? { atLoad: true as const } : {}),
      ...(loadOnly && isBareGlobal(ref) ? { bare: true as const } : {}),
      ...marks,
      ...conditionsOf(this.guards),
    };
    this.offsets.push(offset);
    this.usages.push(usage);
    return usage;
  }

  /**
   * Records the call of a name that is recorded at its import, such as `connect` of
   * `import { connect } from 'node:tls'`, when the call passes known keys. The usage counts only for
   * an API whose data names the options that fail, so the other results stay the same.
   */
  public optionCall(ref: ApiRef, offset: number, keys: readonly PassedKey[]): void {
    const usage = this.api(ref, offset);
    if (usage !== undefined) {
      usage.onlyForOptions = true;
      addPassedKeys(usage, keys);
    }
  }

  /**
   * Records the call of a name that is recorded at its import, such as `randomUUID` of
   * `import { randomUUID } from 'node:crypto'`, when the call fails in global scope.
   */
  public calledName(
    ref: ApiRef,
    offset: number,
    call: Call | undefined,
    keys: readonly PassedKey[] | undefined,
  ): void {
    if (keys !== undefined) {
      this.optionCall(ref, offset, keys);
    }
    const api = normalizeRef(ref);
    const fails = globalScopeMarks(this.#globalScope, api, call, this)?.globalScope === true;
    if (fails || startupCallOf(this.#globalScope, api, call, this) !== undefined) {
      const usage = this.api(ref, offset, false, undefined, call);
      if (usage !== undefined && fails) {
        usage.onlyGlobalScope = true;
      }
    }
  }

  /**
   * Records a form of a call that only the data about calls after load knows, such as
   * `new WebAssembly.Module(bytes)`, so the results of the other targets stay the same.
   */
  public startupOnly(ref: ApiRef, offset: number): void {
    if (this.#globalScope?.startupOnly(ref) === true) {
      this.api(ref, offset);
    }
  }

  /** Records a load of a native addon, of a module from a URL, or of one that only some runtimes have. */
  public load(specifier: string, offset: number, onDemand = false): void {
    const usage = loadUsage(this, specifier, this.#nativeSpecifiers.get(specifier), onDemand);
    if (usage === undefined) return;
    this.offsets.push(offset);
    // A URL is located at its first character, inside the quotes, as an unread import is.
    const inQuotes = usage.kind === 'url' && `'"\``.includes(this.#source[offset] ?? ' ');
    this.usages.push({ ...usage, location: this.location(inQuotes ? offset + 1 : offset) });
  }

  /** Records an access edgefit cannot follow statically. */
  public dynamic(
    ref: ApiRef | undefined,
    display: string,
    reason: string,
    offset: number,
    exported = false,
    supplied = false,
  ): void {
    if (
      this.guards.dead() ||
      (ref !== undefined && isOnlyCalls(this.#globalScope, normalizeRef(ref)))
    ) {
      return;
    }
    this.offsets.push(offset);
    this.usages.push({
      kind: 'dynamic',
      api: ref === undefined ? undefined : normalizeRef(ref),
      display,
      reason,
      location: this.location(offset),
      ...(exported ? { exported: true as const } : {}),
      ...(supplied ? { supplied: true as const } : {}),
      ...conditionsOf(this.guards),
    });
  }
}
