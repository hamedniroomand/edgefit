import { createRequire } from 'node:module';
import path from 'node:path';

import type { OnResolveArgs, OnResolveResult, Plugin } from 'esbuild';

/** The `alias` of a bundler config. */
export interface AliasOptions {
  /** The new module, by the specifier it replaces. Only a whole specifier matches. */
  entries: Readonly<Record<string, string>>;
  /** The folder that a relative path or a package name of `entries` is resolved from. */
  base: string;
}

/** What an import of `specifier` loads in its place, or `undefined` when no alias matches. */
export function aliasOf(alias: AliasOptions | undefined, specifier: string): string | undefined {
  if (alias === undefined || !Object.hasOwn(alias.entries, specifier)) {
    return undefined;
  }
  // wrangler leaves a specifier with an empty alias as it is.
  const target = alias.entries[specifier];
  return target === '' ? undefined : target;
}

/** Resolves as wrangler does: with `require.resolve`, so as Node.js loads a module with `require`. */
function resolveAlias(alias: AliasOptions, args: OnResolveArgs): OnResolveResult | undefined {
  const target = args.kind === 'entry-point' ? undefined : aliasOf(alias, args.path);
  if (target === undefined) {
    return undefined;
  }
  const text = `The alias "${args.path}" of the wrangler config points to "${target}"`;
  try {
    const file = createRequire(path.join(alias.base, 'wrangler')).resolve(target);
    // A Node.js module resolves to its name, and the build of wrangler fails on that.
    return path.isAbsolute(file)
      ? { path: file }
      : { errors: [{ text: `${text}, a Node.js module, which wrangler cannot bundle.` }] };
  } catch {
    return { errors: [{ text: `${text}, which cannot be resolved. Is it installed?` }] };
  }
}

export function aliasPlugin(alias: AliasOptions): Plugin {
  return {
    name: 'edgefit-alias',
    setup(build): void {
      // esbuild compiles filters as Go regular expressions, which reject the `u` flag.
      // oxlint-disable-next-line require-unicode-regexp
      build.onResolve({ filter: /.*/ }, args => resolveAlias(alias, args));
    },
  };
}
