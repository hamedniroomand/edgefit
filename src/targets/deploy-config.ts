import { existsSync } from 'node:fs';
import path from 'node:path';

import { findConfig } from '@/config/load-config.ts';
import { findDenoConfig } from '@/targets/deno/deno-config.ts';
import { cloudflareConfigName } from '@/targets/workerd/cloudflare-config.ts';
import { wranglerConfigNames } from '@/targets/workerd/wrangler.ts';
import type { TargetKey } from '@/types.ts';

function firstFile(directory: string, names: readonly string[]): string | undefined {
  return names.map(name => path.join(directory, name)).find(file => existsSync(file));
}

/** Only looks for files: a config such as `cloudflare.config.ts` is code, and is not run. */
const finders: Partial<Record<TargetKey, (directory: string) => string | undefined>> = {
  workerd: directory => firstFile(directory, [cloudflareConfigName, ...wranglerConfigNames]),
  deno: findDenoConfig,
  'deno-deploy': findDenoConfig,
  'netlify-edge': directory => firstFile(directory, ['netlify.toml']),
};

/** The name of the platform config of `target` in a directory, when it has one. */
export function deployConfig(directory: string, target: TargetKey): string | undefined {
  const file = finders[target]?.(directory);
  return file === undefined ? undefined : path.basename(file);
}

/** The name of the edgefit config in a directory, when it has one. It can set any target. */
export function edgefitConfig(directory: string): string | undefined {
  const file = findConfig(directory);
  return file === undefined ? undefined : path.basename(file);
}
