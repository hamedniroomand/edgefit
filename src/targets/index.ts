import type { GlobalScopeData } from '@/extract/global-scope.ts';
import type { EdgefitConfig, TargetKey } from '@/types.ts';

import { createBunTarget } from './bun/index.ts';
import { createDenoTarget } from './deno/index.ts';
import { withDenoImports } from './deno/shared-imports.ts';
import { createNetlifyEdgeTarget } from './netlify/index.ts';
import type { Target } from './target.ts';
import { createVercelEdgeTarget } from './vercel/index.ts';
import { loadCloudflareConfig } from './workerd/cloudflare-config.ts';
import type { CloudflareConfig } from './workerd/cloudflare-config.ts';
import { createWorkerdTarget } from './workerd/index.ts';

type TargetFactory = (root: string, config: EdgefitConfig, cloudflare?: CloudflareConfig) => Target;

const factories: Record<TargetKey, TargetFactory> = {
  workerd: (root, config, cloudflare) => createWorkerdTarget(root, config.workerd, cloudflare),
  bun: (root, config) => createBunTarget(root, config.bun),
  deno: (root, config) => createDenoTarget(root, config.deno),
  'deno-deploy': (root, config) => createDenoTarget(root, { ...config.deno, deploy: true }),
  'netlify-edge': (root, config) => createNetlifyEdgeTarget(root, config.netlify),
  'vercel-edge': root => createVercelEdgeTarget(root),
};

/** The targets that read deno.json or netlify.toml as their own platform does. */
const denoKeys = new Set<TargetKey>(['deno', 'deno-deploy', 'netlify-edge']);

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

/** `cloudflare` is the loaded `cloudflare.config.ts`, which only `createTargets` reads. */
export function createTarget(
  key: TargetKey,
  root: string,
  config: EdgefitConfig,
  cloudflare?: CloudflareConfig,
): Target {
  const target = factories[key](root, config, cloudflare);
  return denoKeys.has(key) ? target : withDenoImports(target, root, config.deno);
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
