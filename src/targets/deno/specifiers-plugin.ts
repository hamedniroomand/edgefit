import path from 'node:path';

import type { OnResolveArgs, OnResolveResult, Plugin, PluginBuild, ResolveResult } from 'esbuild';

import type { WorkspaceMember } from './deno-config.ts';
import { applyImportMap, isPackageSpecifier, jsrSpecifier, npmSpecifier } from './import-map.ts';
import type { ImportMap } from './import-map.ts';

// Marks the plugin's own `build.resolve` calls so it does not map a specifier twice.
const remapped = Symbol('edgefit-deno-remapped');

/** Deno applies the import map to the project's own code; npm packages resolve the Node way. */
function isProjectImport(args: OnResolveArgs): boolean {
  return !args.importer.split(/[/\\]/u).includes('node_modules');
}

/** Deno reads the import map of the workspace member that holds the importing file. */
function importMapFor(
  importer: string,
  importMap: ImportMap | undefined,
  members: readonly WorkspaceMember[],
): ImportMap | undefined {
  const [member] = members
    .filter(item => {
      const relative = path.relative(item.directory, importer);
      return !relative.startsWith('..') && !path.isAbsolute(relative);
    })
    .toSorted((left, right) => right.directory.length - left.directory.length);
  return member === undefined ? importMap : member.importMap;
}

/**
 * The file a `jsr:` specifier names, when it names a member of the workspace.
 * ponytail: the version range is not checked. Deno uses the registry when the member does not
 * satisfy it. Upgrade with a semver check.
 */
function workspaceFile(specifier: string, members: readonly WorkspaceMember[]): string | undefined {
  const parsed = jsrSpecifier(specifier);
  const member = members.find(item => item.name === parsed?.name);
  const target = member?.exports[parsed?.key ?? ''];
  return member === undefined || target === undefined
    ? undefined
    : path.resolve(member.directory, target);
}

async function resolveMarked(
  build: PluginBuild,
  specifier: string,
  args: OnResolveArgs,
): Promise<ResolveResult> {
  const result = await build.resolve(specifier, {
    kind: args.kind,
    importer: args.importer,
    resolveDir: args.resolveDir,
    pluginData: remapped,
  });
  return result;
}

function isOwnCall(args: OnResolveArgs): boolean {
  return args.pluginData === remapped || args.kind === 'entry-point';
}

/** What the import map of the importing file makes of the specifier. */
function mappedBy(
  args: OnResolveArgs,
  importMap: ImportMap | undefined,
  members: readonly WorkspaceMember[],
): string | undefined {
  const map = importMapFor(args.importer, importMap, members);
  return map !== undefined && isProjectImport(args) ? applyImportMap(args.path, map) : undefined;
}

/** Resolves a specifier the way Deno reads it, or returns `undefined` for one esbuild can read. */
async function resolveAsDeno(
  build: PluginBuild,
  args: OnResolveArgs,
  mapped: string | undefined,
  members: readonly WorkspaceMember[],
): Promise<OnResolveResult | undefined> {
  const specifier = mapped ?? args.path;
  if (specifier.startsWith('jsr:')) {
    const file = workspaceFile(specifier, members);
    return file === undefined ? { path: specifier, external: true } : { path: file };
  }
  const bare = npmSpecifier(specifier);
  if (bare === undefined && mapped === undefined) {
    return;
  }
  const result = await resolveMarked(build, bare ?? specifier, args);
  if (result.errors.length > 0) {
    return { errors: result.errors };
  }
  return {
    path: result.path,
    external: result.external,
    namespace: result.namespace,
    sideEffects: result.sideEffects,
    suffix: result.suffix,
  };
}

/** What a plugin did with the imports that only Deno reads. */
export interface DenoImportUse {
  /** An entry of the import map resolved an import. */
  usedMap: () => void;
  /** A written `npm:` or `jsr:` specifier was resolved. */
  usedSpecifier: () => void;
  /** Neither the target nor deno.json resolves this import. */
  failed: (specifier: string, mapped: string | undefined) => void;
}

/**
 * For a target that is not Deno: what the target resolves on its own, such as with `tsconfig.json`
 * paths or `node_modules`, comes first. The rest of the project's own imports is read as Deno does.
 */
function fallbackResolver(
  build: PluginBuild,
  importMap: ImportMap | undefined,
  members: readonly WorkspaceMember[],
  use: DenoImportUse,
): (args: OnResolveArgs) => Promise<OnResolveResult | undefined> {
  return async args => {
    if (isOwnCall(args) || !isProjectImport(args)) {
      return;
    }
    const mapped = mappedBy(args, importMap, members);
    if (mapped === undefined && !isPackageSpecifier(args.path)) {
      return;
    }
    const own = await resolveMarked(build, args.path, args);
    if (own.errors.length === 0) {
      return;
    }
    const result = await resolveAsDeno(build, args, mapped, members);
    // esbuild then fails on its own, with the message and the retries of a project without the map.
    if (result === undefined || result.errors !== undefined) {
      use.failed(args.path, mapped);
      return;
    }
    if (mapped === undefined) {
      use.usedSpecifier();
    } else {
      use.usedMap();
    }
    return result;
  };
}

function onEveryImport(
  name: string,
  resolver: (build: PluginBuild) => Parameters<PluginBuild['onResolve']>[1],
): Plugin {
  return {
    name,
    setup(build): void {
      // esbuild compiles filters as Go regular expressions, which reject the `u` flag.
      // oxlint-disable-next-line require-unicode-regexp
      build.onResolve({ filter: /.*/ }, resolver(build));
    },
  };
}

/**
 * Resolves Deno specifiers before esbuild does: applies the import map, reads `npm:pkg@1` as
 * `pkg`, follows `jsr:` packages of the workspace, and leaves other `jsr:` packages out of the graph.
 */
export function denoSpecifiers(
  importMap: ImportMap | undefined,
  members: readonly WorkspaceMember[] = [],
): Plugin {
  return onEveryImport('edgefit-deno-specifiers', build => async args => {
    if (isOwnCall(args)) {
      return;
    }
    const mapped = mappedBy(args, importMap, members);
    const result = await resolveAsDeno(build, args, mapped, members);
    return result;
  });
}

export function denoImportFallback(
  importMap: ImportMap | undefined,
  members: readonly WorkspaceMember[],
  use: DenoImportUse,
): Plugin {
  return onEveryImport('edgefit-deno-import-fallback', build =>
    fallbackResolver(build, importMap, members, use),
  );
}
