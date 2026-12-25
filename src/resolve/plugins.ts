import path from 'node:path';

import type { Metafile, Plugin } from 'esbuild';

import { aliasedSpecifier } from '@/data/builtins.ts';
import type { RuntimeScheme } from '@/data/builtins.ts';

import { aliasOf, aliasPlugin } from './alias.ts';
import type { AliasOptions } from './alias.ts';
import type { ImportLink } from './graph.ts';
import { importWrappers } from './import-wrappers.ts';
import { mainOnly } from './main-only.ts';
import { optionalPeers } from './optional-peers.ts';
import { runtimeExternals } from './runtime-externals.ts';
import { nestedTsconfigs } from './tsconfig.ts';

/** The esbuild plugins of a graph build: the target's own resolvers run first. */
export function graphPlugins(
  options: {
    root: string;
    entries: readonly string[];
    plugins?: readonly Plugin[];
    alias?: AliasOptions | undefined;
    runtimeSchemes?: readonly RuntimeScheme[];
  },
  missing: Set<string>,
): Plugin[] {
  return [
    // First, as in wrangler, so an alias can also replace a Node.js module.
    ...(options.alias === undefined ? [] : [aliasPlugin(options.alias)]),
    ...(options.plugins ?? []),
    runtimeExternals(options.runtimeSchemes ?? []),
    importWrappers,
    mainOnly(new Set(options.entries.map(entry => path.resolve(options.root, entry)))),
    optionalPeers(missing),
    nestedTsconfigs(options.root),
  ];
}

/**
 * The links of the imports of a module, and the specifiers among them that `alias` replaces. The
 * link of a replaced runtime module holds its specifier with the mark of `aliasedSpecifier`.
 */
export function linksOf(
  imports: Metafile['inputs'][string]['imports'],
  alias: AliasOptions | undefined,
): { links: ImportLink[]; aliased: string[] } {
  const aliased: string[] = [];
  const links = imports.map(({ path: file, original, kind }): ImportLink => {
    if (original === undefined || aliasOf(alias, original) === undefined) {
      return { path: file, original, kind };
    }
    aliased.push(original);
    return { path: file, original: aliasedSpecifier(original), kind, alias: true };
  });
  return { links, aliased };
}
