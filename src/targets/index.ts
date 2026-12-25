import type { GlobalScopeData } from '@/extract/global-scope.ts';
import type { EdgefitConfig, TargetKey } from '@/types.ts';

import { createTarget, factories } from './create-target.ts';
import type { Target } from './target.ts';
import { loadCloudflareConfig } from './workerd/cloudflare-config.ts';

export { createTarget };

export const targetKeys = Object.keys(factories) as TargetKey[];

// deno-deploy is left out while its override layer is empty: its column would repeat deno's.
// netlify-edge has a layer now, but adding its column changes the compare table and is its own
// change. vercel-edge is experimental: its data is Vercel's documentation, not a dump.
export const compareTargetKeys = targetKeys.filter(
  key => key !== 'deno-deploy' && key !== 'netlify-edge' && key !== 'vercel-edge',
);

export function isTargetKey(value: string): value is TargetKey {
  return Object.hasOwn(factories, value);
}

/** The targets of a run. `cloudflare.config.ts` is run code, so it is loaded once, and only for workerd. */
export async function createTargets(
  keys: readonly TargetKey[],
  root: string,
  config: EdgefitConfig,
): Promise<Target[]> {
  const cloudflare = keys.includes('workerd')
    ? await loadCloudflareConfig(root, config.workerd)
    : undefined;
  return keys.map(key => createTarget(key, root, config, cloudflare));
}

/**
 * The tracked globals that the target lacks and that only a read at load fails, such as `document`.
 * A read of one by its plain name throws where the global is missing, whatever the code does with it.
 */
export function loadOnlyGlobals(target: Target): Set<string> {
  return new Set(
    [...target.globals].filter(
      name => target.lookup({ module: '*globals*', path: [name] }).loadOnly !== undefined,
    ),
  );
}

/** What the data of the target says about calls in global scope, for one that has such data. */
export function globalScopeOf(target: Target): GlobalScopeData | undefined {
  const names = target.globalScopeGlobals;
  return names === undefined
    ? undefined
    : {
        formOf: api => target.lookup(api).globalScope?.form,
        startupOnly: api => target.lookup(api).startup !== undefined,
        globals: new Set([...names].filter(name => !target.globals.has(name))),
      };
}

export type { Target, TargetInfo } from './target.ts';
