import { existsSync } from 'node:fs';
import path from 'node:path';

import { EdgefitError } from '@/errors.ts';
import type { EdgefitConfig } from '@/types.ts';

import { importConfig } from './import-config.ts';
import { validateConfig } from './validate-config.ts';

export const configNames = [
  'edgefit.config.ts',
  'edgefit.config.mts',
  'edgefit.config.js',
  'edgefit.config.mjs',
];

export interface LoadedConfig {
  file: string | undefined;
  config: EdgefitConfig;
}

export function findConfig(root: string): string | undefined {
  return configNames.map(name => path.join(root, name)).find(file => existsSync(file));
}

export async function loadConfig(root: string, explicitFile?: string): Promise<LoadedConfig> {
  const file = explicitFile === undefined ? findConfig(root) : path.resolve(root, explicitFile);
  if (file === undefined) {
    return { file: undefined, config: {} };
  }
  if (!existsSync(file)) {
    throw new EdgefitError(`Config file not found: ${file}`);
  }
  let value: unknown;
  try {
    value = await importConfig(file);
  } catch (error) {
    throw new EdgefitError(`Could not load ${file}: ${(error as Error).message}`);
  }
  return { file, config: validateConfig(value, path.relative(root, file)) };
}
