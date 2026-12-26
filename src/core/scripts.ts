import { readFileSync } from 'node:fs';
import path from 'node:path';

import { extractModule } from '@/extract/index.ts';
import type { ExtractOptions, ExtractedModule } from '@/extract/index.ts';
import type { GraphModule, ModuleGraph } from '@/resolve/graph.ts';
import { isProjectScript, keepsUnusedImports } from '@/resolve/tsconfig.ts';
import type { ApiRef, Usage } from '@/types.ts';

import { dropFollowed, followAliases } from './aliases.ts';
import { NativePackages } from './native-packages.ts';
import {
  followChecks,
  followRequiredLists,
  followStrings,
  sharedMethods,
} from './string-imports.ts';
import { uncheckedImports, urlSpecifiers } from './unchecked-imports.ts';

export function toPosix(file: string): string {
  return file.split(path.sep).join('/');
}

export interface ScanOptions {
  /**
   * Leave out what only unused exports use. Build output has been through that already,
   * and its exports are not the ones the source names.
   */
  trace: boolean;
  /** The target's platform stubs out a Node.js module it lacks, so only reading from one fails. */
  lazyNodeImports?: boolean;
  /** The target's bundler fails on a runtime module it lacks, see `Target.failsBuildOnMissing`. */
  failsBuildOnMissing?: boolean;
  nodeEnv: string | undefined;
  /** The constants of the bundler config, see `Target.define`. */
  define?: Readonly<Record<string, string>> | undefined;
  /** Do not report an optional peer dependency that is not installed. The caller lists it instead. */
  leaveOutMissingPeers?: boolean;
  /** Name the exports of the entry's package that reach a usage, when only some of them do. */
  byExport?: boolean;
  /** The options that the data names as a path, such as `auth.lock`. A file lists each one that it sets. */
  optionPaths?: readonly string[];
  /** The tracked globals that only a read at load fails. A check of one by its plain name throws there. */
  loadOnlyGlobals?: ReadonlySet<string>;
  /** What the target says about calls in global scope. */
  globalScope?: ExtractOptions['globalScope'];
}

// esbuild's metafile also lists JSON and asset inputs, which hold no code.
const scriptFile = /\.[cm]?[jt]sx?$/u;

/** The optional peers to report as unknown: none when the caller lists them instead. */
function peers(module: GraphModule, options: ScanOptions): readonly string[] {
  return options.leaveOutMissingPeers === true ? [] : module.missingPeers;
}

function isComputedRequire(usage: Usage): boolean {
  return usage.kind === 'dynamic' && usage.display.startsWith('require(');
}

/** The native usage of the package covers the computed `require` of its loader. */
function withoutLoaderRequires(found: ExtractedModule, covered: boolean): ExtractedModule {
  if (!covered) {
    return found;
  }
  const keep = found.usages.map(usage => !isComputedRequire(usage));
  return {
    ...found,
    usages: found.usages.filter((_usage, index) => keep[index] === true),
    offsets: found.offsets.filter((_offset, index) => keep[index] === true),
  };
}

export interface Script {
  file: string;
  found: ExtractedModule;
  /** The imports that are not followed, as unknown usages. */
  unchecked: Usage[];
}

type Extraction = {
  entries: ReadonlySet<string>;
  root: string;
  globals: ReadonlySet<string>;
  options: ScanOptions;
  tsconfigs: Map<string, boolean>;
  native: NativePackages;
};

function extractOne(
  { root, globals, options, tsconfigs, native, entries }: Extraction,
  file: string,
  module: GraphModule,
  source: string,
  importedModules?: ReadonlyMap<string, ApiRef>,
  importedStrings?: ReadonlyMap<string, string>,
  importedChecks?: ExtractedModule['checks'],
  sharedMethods?: ReadonlySet<string>,
  requiredLists?: ExtractOptions['requiredLists'],
): ExtractedModule {
  return extractModule(toPosix(file), source, {
    globals,
    imported: !entries.has(file),
    shape: options.trace,
    lazyNodeImports: options.lazyNodeImports,
    // A specifier that leads to a file is not the runtime's module: a package named `bun`.
    bundled: new Set([
      ...module.links.flatMap(link => link.original ?? []),
      ...(module.disabled ?? []),
    ]),
    broken: new Set(options.failsBuildOnMissing === true ? module.brokenImports : []),
    keepUnusedImports:
      isProjectScript(file) && keepsUnusedImports(path.resolve(root, file), root, tsconfigs),
    nodeEnv: options.nodeEnv,
    define: options.define,
    aliased: new Set(module.aliased),
    urls: urlSpecifiers(module.externals, module.written),
    nativeSpecifiers: native.specifiers(file, module),
    importedModules,
    importedStrings,
    importedChecks,
    sharedMethods,
    requiredLists,
    optionPaths: options.optionPaths,
    loadOnlyGlobals: options.loadOnlyGlobals,
    globalScope: options.globalScope,
  });
}

function uncheckedOf(
  file: string,
  source: string,
  module: GraphModule,
  options: ScanOptions,
  seenUrls: ReadonlySet<string> | undefined,
): Usage[] {
  return uncheckedImports(
    toPosix(file),
    source,
    module.externals,
    peers(module, options),
    module.missingRequires,
    module.written,
    seenUrls,
  );
}

type First = {
  file: string;
  module: GraphModule;
  source: string;
  found: ExtractedModule;
  /** How many specifiers of the file are native addons before the second pass. */
  natives: number;
};

function firstPass(context: Extraction, graph: ModuleGraph): First[] {
  return [...graph.modules]
    .filter(([file]) => scriptFile.test(file))
    .map(([file, module]) => {
      const source = readFileSync(path.resolve(context.root, file), 'utf8');
      const found = extractOne(context, file, module, source);
      return { file, module, source, found, natives: context.native.specifiers(file, module).size };
    });
}

/**
 * Extracts every script of the graph. A Node.js module that a file exports under a name is that
 * module in the files that import the name, so those files are extracted again with it. So are
 * the files that import a package that is native because it finds its addon with a computed `require`.
 * A file is also extracted again when another file mentions a method that its classes get a list for.
 */
export function extractScripts(
  graph: ModuleGraph,
  root: string,
  globals: ReadonlySet<string>,
  options: ScanOptions,
): Script[] {
  const native = new NativePackages(root);
  const context = {
    root,
    globals,
    options,
    tsconfigs: new Map<string, boolean>(),
    native,
    entries: new Set(graph.entries),
  };
  const first = firstPass(context, graph);
  native.findBy(
    first.filter(({ found }) => found.usages.some(isComputedRequire)).map(({ file }) => file),
  );
  const firstFound = new Map(first.map(({ file, found }) => [file, found]));
  const aliases = options.trace ? followAliases(graph, firstFound) : undefined;
  const strings = options.trace ? followStrings(graph, firstFound) : undefined;
  const checks = options.trace ? followChecks(graph, firstFound) : undefined;
  const lists = options.trace ? followRequiredLists(graph, firstFound) : undefined;
  const shared = sharedMethods(first);
  return first.map(({ file, module, source, found, natives }) => {
    const seeds = aliases?.seeds.get(file);
    const texts = strings?.get(file);
    const held = checks?.get(file);
    const required = lists?.get(file);
    const again =
      seeds !== undefined ||
      texts !== undefined ||
      held !== undefined ||
      required !== undefined ||
      shared.has(file) ||
      native.specifiers(file, module).size !== natives;
    const second = again
      ? extractOne(context, file, module, source, seeds, texts, held, shared.get(file), required)
      : found;
    return {
      file,
      found: withoutLoaderRequires(
        dropFollowed(second, aliases?.followed.get(file)),
        native.covers(file),
      ),
      unchecked: uncheckedOf(file, source, module, options, second.seenUrls),
    };
  });
}
