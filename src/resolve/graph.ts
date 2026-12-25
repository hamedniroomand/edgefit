import { realpathSync } from 'node:fs';
import path from 'node:path';

import { build } from 'esbuild';
import type { Loader, Message, Metafile, Plugin } from 'esbuild';

import { toResolveError } from './errors.ts';
import { acceptMissingRequires } from './missing-requires.ts';
import { isNodeMode } from './node-mode.ts';
import { acceptMissingPeers, importKey, moduleName } from './optional-peers.ts';
import { graphPlugins, linksOf } from './plugins.ts';
import { acceptMissingModules, recordWritten, writtenIn } from './runtime-externals.ts';
import { tsconfigRawFor } from './tsconfig.ts';

/** An import of a module in the graph, as esbuild resolved it. */
export interface ImportLink {
  /** The imported module, as a key of `ModuleGraph.modules`. */
  path: string;
  /** The specifier as written in the source, when esbuild kept it. See `alias`. */
  original: string | undefined;
  /** esbuild's kind: `import-statement`, `dynamic-import`, `require-call`, and others. */
  kind: string;
  /** Set when the specifier is a key of the bundler's `alias`, see `aliasedSpecifier`. */
  alias?: true;
}

export interface GraphModule {
  imports: string[];
  links: ImportLink[];
  /** Imports left out of the graph, such as `node:fs` or `jsr:@std/path@^1`. */
  externals: string[];
  /** How the code writes the externals that the target's resolver maps from another specifier. */
  written?: ReadonlyMap<string, string>;
  /** The externals that are optional peer dependencies which are not installed. */
  missingPeers: string[];
  missingRequires?: string[];
  /** The specifiers of the module that the bundler's `alias` replaces, as written. */
  aliased?: string[];
  /** The externals of another runtime that esbuild cannot resolve, so its build fails. */
  brokenImports?: string[];
  /** Specifiers that the `browser` field maps to an empty module. */
  disabled?: string[];
  /** Whether esbuild can read the file in node mode. See `isNodeMode`. */
  nodeMode?: boolean;
  /** The bundler leaves the whole module out, as for an unused one of a package without side effects. */
  dropped?: true;
}

export interface ModuleGraph {
  /** The entries, as keys of `modules`. */
  entries: string[];
  /** Modules reached from the entry, keyed by path relative to the project root. */
  modules: Map<string, GraphModule>;
}

export interface ResolveOptions {
  root: string;
  /** One or more entries, relative to the root. Each one is bundled as its own entry point. */
  entries: readonly string[];
  conditions: readonly string[];
  platform: 'browser' | 'node';
  /** What `process.env.NODE_ENV` is replaced with, so an import in a removed branch is not followed. */
  nodeEnv: string | undefined;
  /** The `alias` of the target's bundler config. */
  alias?: Parameters<typeof graphPlugins>[0]['alias'];
  /** The `define` of the target's bundler config, without what `nodeEnv` covers. */
  define?: Readonly<Record<string, string>> | undefined;
  /** The runtime modules the target provides. Left out, it provides none. */
  runtimeSchemes?: Parameters<typeof graphPlugins>[0]['runtimeSchemes'];
  /** Target resolvers that run before edgefit's own. */
  plugins?: readonly Plugin[];
}

const mainFields = {
  browser: ['browser', 'module', 'main'],
  node: ['module', 'main'],
};

const assetExtensions = [
  '.wasm',
  '.bin',
  '.txt',
  '.html',
  '.sql',
  '.css',
  '.svg',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.woff',
  '.woff2',
  '.node',
];

// Assets can be imported but hold no code to scan. The import site of a `.node` addon is reported.
const assetLoaders: Record<string, Loader> = Object.fromEntries(
  assetExtensions.map(extension => [extension, 'empty']),
);

function isBuildFailure(error: unknown): error is { errors: Message[] } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'errors' in error &&
    Array.isArray(error.errors) &&
    error.errors.length > 0
  );
}

async function bundleMetafile(
  options: ResolveOptions,
  accepted: Set<string>,
  missingRequires: Set<string>,
  broken: Set<string>,
): Promise<Metafile> {
  const define: Record<string, string> = { ...options.define };
  if (options.nodeEnv !== undefined) {
    define['process.env.NODE_ENV'] = JSON.stringify(options.nodeEnv);
  }
  try {
    const result = await build({
      absWorkingDir: options.root,
      entryPoints: [...new Set(options.entries)],
      bundle: true,
      write: false,
      metafile: true,
      outdir: 'edgefit-out',
      // Two entries named `index.ts` in different directories must not clash on one output file.
      entryNames: '[dir]/[name]-[hash]',
      platform: options.platform,
      format: 'esm',
      conditions: [...options.conditions],
      mainFields: mainFields[options.platform],
      loader: assetLoaders,
      tsconfigRaw: tsconfigRawFor(options.root),
      define,
      logLevel: 'silent',
      plugins: graphPlugins(options, new Set([...accepted, ...missingRequires, ...broken])),
    });
    return result.metafile;
  } catch (error) {
    if (
      isBuildFailure(error) &&
      (acceptMissingModules(options.root, error.errors, broken) ||
        acceptMissingPeers(options.root, error.errors, accepted) ||
        acceptMissingRequires(options.root, error.errors, missingRequires))
    ) {
      return bundleMetafile(options, accepted, missingRequires, broken);
    }
    throw isBuildFailure(error) ? toResolveError(error.errors) : error;
  }
}

/** The optional peer dependencies that are not installed, and that the code in the graph imports. */
export function missingPeersOf(graph: ModuleGraph): string[] {
  const names = [...graph.modules.values()].flatMap(module => module.missingPeers.map(moduleName));
  return [...new Set(names)].toSorted();
}

/** esbuild names a module that the `browser` field maps to `false` with this prefix. It is an empty module, not a file. */
const disabledPrefix = '(disabled):';

/** The files with code in the output. The bundler drops the others. */
function emittedFiles(metafile: Metafile): Set<string> {
  return new Set(
    Object.values(metafile.outputs).flatMap(output =>
      Object.entries(output.inputs).flatMap(([file, { bytesInOutput }]) =>
        bytesInOutput > 0 ? [file] : [],
      ),
    ),
  );
}

/** Resolves the module graph from an entry the way the target's bundler would. */
export async function resolveGraph(requested: ResolveOptions): Promise<ModuleGraph> {
  const written = new Map<string, string>();
  const options = {
    ...requested,
    // esbuild reports importers by real path, so the root must be a real path too.
    root: realpathSync(requested.root),
    plugins: (requested.plugins ?? []).map(plugin => recordWritten(plugin, written)),
  };
  const accepted = new Set<string>();
  const missingRequires = new Set<string>();
  const broken = new Set<string>();
  const metafile = await bundleMetafile(options, accepted, missingRequires, broken);
  const modules = new Map<string, GraphModule>();
  const emitted = emittedFiles(metafile);
  const scopes = new Map<string, boolean>();
  for (const [file, input] of Object.entries(metafile.inputs)) {
    if (file.startsWith(disabledPrefix)) {
      continue;
    }
    const internal = input.imports.filter(
      item => item.external !== true && !item.path.startsWith(disabledPrefix),
    );
    const imports = internal.map(item => item.path);
    const { links, aliased } = linksOf(internal, options.alias);
    const externals = input.imports.filter(item => item.external === true).map(item => item.path);
    const importer = path.resolve(options.root, file);
    const externalsIn = (keys: ReadonlySet<string>): string[] =>
      externals.filter(item => keys.has(importKey(importer, item)));
    modules.set(file, {
      imports,
      links,
      aliased,
      externals,
      written: writtenIn(importer, externals, written),
      missingPeers: externalsIn(accepted),
      missingRequires: externalsIn(missingRequires),
      brokenImports: externalsIn(broken),
      disabled: input.imports.flatMap(item =>
        item.path.startsWith(disabledPrefix) ? (item.original ?? []) : [],
      ),
      nodeMode: isNodeMode(importer, scopes),
      ...(emitted.has(file) ? {} : { dropped: true as const }),
    });
  }
  const entries = Object.values(metafile.outputs).flatMap(output => output.entryPoint ?? []);
  return { entries: [...new Set(entries)], modules };
}
