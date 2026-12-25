import { statSync } from 'node:fs';
import path from 'node:path';

import type { CliIo } from '@/cli/io.ts';
import { loadConfig } from '@/config/load-config.ts';
import { EdgefitError } from '@/errors.ts';
import type { EdgefitConfig, TargetKey } from '@/types.ts';

export interface ProjectArgs {
  root: string | undefined;
  config: string | undefined;
  targets: TargetKey[] | undefined;
  entry: string[] | undefined;
  env: string | undefined;
}

/** An error other than a missing path, such as no permission, also means that it cannot be used. */
function isDirectory(directory: string): boolean {
  try {
    return statSync(directory).isDirectory();
  } catch {
    return false;
  }
}

/** The project root and its config file, with command-line flags taking precedence. */
export async function loadProject(
  args: ProjectArgs,
  io: CliIo,
): Promise<{ root: string; config: EdgefitConfig }> {
  const root = path.resolve(io.cwd, args.root ?? '.');
  if (!isDirectory(root)) {
    throw new EdgefitError(`The root ${root} is not a directory.`, 'Check the --root path.');
  }
  const loaded = await loadConfig(root, args.config);
  const config: EdgefitConfig = {
    ...loaded.config,
    ...(args.targets === undefined ? {} : { targets: args.targets }),
    ...(args.entry === undefined ? {} : { entry: args.entry }),
  };
  if (args.env !== undefined) {
    // Only the workerd target reads it, so another run would ignore it without a word.
    if (args.env !== '' && !(config.targets ?? ['workerd']).includes('workerd')) {
      throw new EdgefitError(
        '--env names a wrangler environment or a mode, and this run does not check workerd.',
        'Add the workerd target, or leave out --env.',
      );
    }
    config.workerd = { ...config.workerd, environment: args.env };
  }
  return { root, config };
}
