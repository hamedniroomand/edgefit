import type { EdgefitConfig, TargetKey } from '@/types.ts';

import { createBunTarget } from './bun/index.ts';
import { createDenoTarget } from './deno/index.ts';
import { withDenoImports } from './deno/shared-imports.ts';
import { withLifecycleNote } from './lifecycle.ts';
import { createNetlifyEdgeTarget } from './netlify/index.ts';
import type { Target } from './target.ts';
import { createVercelEdgeTarget } from './vercel/index.ts';
import type { CloudflareConfig } from './workerd/cloudflare-config.ts';
import { createWorkerdTarget } from './workerd/index.ts';

type TargetFactory = (root: string, config: EdgefitConfig, cloudflare?: CloudflareConfig) => Target;

export const factories: Record<TargetKey, TargetFactory> = {
  workerd: (root, config, cloudflare) => createWorkerdTarget(root, config.workerd, cloudflare),
  bun: (root, config) => createBunTarget(root, config.bun),
  deno: (root, config) => createDenoTarget(root, config.deno),
  'deno-deploy': (root, config) => createDenoTarget(root, { ...config.deno, deploy: true }),
  'netlify-edge': (root, config) => createNetlifyEdgeTarget(root, config.netlify),
  'vercel-edge': root => createVercelEdgeTarget(root),
};

/** The targets that read deno.json or netlify.toml as their own platform does. */
const denoKeys = new Set<TargetKey>(['deno', 'deno-deploy', 'netlify-edge']);

/** `cloudflare` is the loaded `cloudflare.config.ts`, which only `createTargets` reads. */
export function createTarget(
  key: TargetKey,
  root: string,
  config: EdgefitConfig,
  cloudflare?: CloudflareConfig,
): Target {
  const target = withLifecycleNote(factories[key](root, config, cloudflare));
  return denoKeys.has(key) ? target : withDenoImports(target, root, config.deno);
}
