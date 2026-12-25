import path from 'node:path';

import type { Message, OnResolveArgs, OnResolveResult, Plugin, PluginBuild } from 'esbuild';

import { builtinName, schemeOf } from '@/data/builtins.ts';
import type { RuntimeScheme } from '@/data/builtins.ts';

import { importKey } from './optional-peers.ts';

function resolveRuntimeModule(
  args: OnResolveArgs,
  provided: readonly RuntimeScheme[],
): OnResolveResult | undefined {
  const scheme = schemeOf(args.path);
  const external =
    builtinName(args.path) !== undefined ||
    args.path.startsWith('node:') ||
    (scheme !== undefined && provided.includes(scheme));
  return args.kind !== 'entry-point' && external ? { path: args.path, external: true } : undefined;
}

/**
 * Keeps the modules that the target provides (Node built-ins, its own scheme) out of the graph.
 * A module of another runtime is left to esbuild, which resolves a package named `bun` and fails
 * the build where the real bundler does, see `acceptMissingModules`.
 */
export function runtimeExternals(provided: readonly RuntimeScheme[]): Plugin {
  return {
    name: 'edgefit-runtime-externals',
    setup(build): void {
      // esbuild compiles filters as Go regular expressions, which reject the `u` flag.
      // oxlint-disable-next-line require-unicode-regexp
      build.onResolve({ filter: /.*/ }, args => resolveRuntimeModule(args, provided));
    },
  };
}

/**
 * Adds the failed imports of another runtime's module to `accepted`, so they are kept out of the
 * graph and reported. esbuild fails only for a load that no `try` or rejection handler covers.
 */
export function acceptMissingModules(
  root: string,
  messages: readonly Message[],
  accepted: Set<string>,
): boolean {
  let added = false;
  for (const { location, text } of messages) {
    const specifier = /^Could not resolve "([^"]+)"/u.exec(text)?.[1];
    if (specifier === undefined || schemeOf(specifier) === undefined || location === null) {
      continue;
    }
    const key = importKey(path.resolve(root, location.file), specifier);
    added ||= !accepted.has(key);
    accepted.add(key);
  }
  return added;
}

/**
 * Records how the code writes an import that a plugin maps to another name and keeps out of the
 * graph, such as `std/path.ts` for a URL. esbuild's metafile has only the name after the mapping.
 */
export function recordWritten(plugin: Plugin, written: Map<string, string>): Plugin {
  return {
    name: plugin.name,
    async setup(build): Promise<void> {
      const onResolve: PluginBuild['onResolve'] = (options, callback) => {
        build.onResolve(options, async args => {
          const result = await callback(args);
          if (result?.external === true && result.path !== undefined && result.path !== args.path) {
            written.set(importKey(args.importer, result.path), args.path);
          }
          return result;
        });
      };
      await plugin.setup({ ...build, onResolve });
    },
  };
}

/** How the module writes those of its externals that `recordWritten` saw, by external. */
export function writtenIn(
  importer: string,
  externals: readonly string[],
  written: ReadonlyMap<string, string>,
): Map<string, string> {
  return new Map(
    externals.flatMap(item => {
      const specifier = written.get(importKey(importer, item));
      return specifier === undefined ? [] : [[item, specifier]];
    }),
  );
}
