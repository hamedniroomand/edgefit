import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import type { Plugin } from 'esbuild';

import { importConfig } from '@/config/import-config.ts';
import { EdgefitError } from '@/errors.ts';
import type { WorkerdOptions } from '@/types.ts';

import { isRecord } from './wrangler.ts';

/** The only name that `cf` reads. */
export const cloudflareConfigName = 'cloudflare.config.ts';

export interface CloudflareConfig {
  file: string;
  /** `worker.entrypoint`, not set for a Worker with assets only. */
  main: string | undefined;
  compatibilityDate: string;
  compatibilityFlags: string[];
  /** Whether Vite builds the project, and not wrangler. */
  vite: boolean;
  /** Whether the config read the mode it was given, so that another mode can change it. */
  readsMode: boolean;
}

/** esbuild compiles filters as Go regular expressions, which reject the `u` flag. */
function asFilter({ source, flags }: RegExp): RegExp {
  return new RegExp(source, flags.replace('u', ''));
}

const everyPath = asFilter(/.*/u);

/**
 * An import with `type: 'cf-worker'` gives the path of the Worker and does not load it, as in `cf`:
 * a relative path starts at the importing file, and any other name is kept.
 */
const workerImports: Plugin = {
  name: 'cf-worker',
  setup(build) {
    build.onResolve({ filter: everyPath }, args => {
      if (args.with.type !== 'cf-worker') {
        return;
      }
      const relative = args.path.startsWith('./') || args.path.startsWith('../');
      const target = relative ? path.resolve(args.resolveDir, args.path) : args.path;
      return { path: target, namespace: 'cf-worker' };
    });
    build.onLoad({ filter: everyPath, namespace: 'cf-worker' }, args => ({
      contents: `export default ${JSON.stringify(args.path)};`,
      loader: 'js',
    }));
  },
};

/** Whether `cf` builds the project with Vite, which it does with Cloudflare's Vite plugin. */
function usesVite(root: string): boolean {
  const file = path.join(root, 'package.json');
  if (!existsSync(file)) {
    return false;
  }
  try {
    const manifest = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
    return [manifest.dependencies, manifest.devDependencies].some(
      table => isRecord(table) && '@cloudflare/vite-plugin' in table,
    );
  } catch {
    return false;
  }
}

/** The mode that `--env` or `workerd.environment` names. An empty name is the default mode. */
export function namedMode({ environment }: WorkerdOptions): string | undefined {
  return environment === '' ? undefined : environment;
}

/** The value of a definition, which `cf` allows to be a function of the context, or a promise. */
async function resolved(value: unknown, context: object): Promise<unknown> {
  return await (typeof value === 'function'
    ? (value as (context: object) => unknown)(context)
    : value);
}

function fail(field: string, expected: string, value: unknown): never {
  const got = value === undefined ? 'undefined' : JSON.stringify(value);
  throw new EdgefitError(
    `${cloudflareConfigName}: "${field}" should be ${expected} but got ${got}.`,
  );
}

/** The fields of the Worker that change the check. */
function workerFields(worker: unknown): Omit<CloudflareConfig, 'file' | 'vite' | 'readsMode'> {
  if (!isRecord(worker)) {
    return fail('worker', 'an object', worker);
  }
  const { compatibilityDate, compatibilityFlags = [] } = worker;
  // The namespace of a `cf-worker` import holds the path as its default.
  const entrypoint = isRecord(worker.entrypoint) ? worker.entrypoint.default : worker.entrypoint;
  if (entrypoint !== undefined && typeof entrypoint !== 'string') {
    return fail('worker.entrypoint', 'a path or a cf-worker import', worker.entrypoint);
  }
  if (typeof compatibilityDate !== 'string') {
    return fail('worker.compatibilityDate', 'a string', compatibilityDate);
  }
  if (
    !Array.isArray(compatibilityFlags) ||
    !compatibilityFlags.every(flag => typeof flag === 'string')
  ) {
    return fail('worker.compatibilityFlags', 'an array of strings', compatibilityFlags);
  }
  return { main: entrypoint, compatibilityDate, compatibilityFlags };
}

function loadError(error: unknown): EdgefitError {
  const { code } = error as NodeJS.ErrnoException;
  const message = error instanceof Error ? error.message : String(error);
  if (
    code === 'ERR_MODULE_NOT_FOUND' &&
    /package '(?:[^']*\/node_modules\/)?cf(?:\/config)?'|\/node_modules\/cf\//u.test(message)
  ) {
    return new EdgefitError(
      `Could not load ${cloudflareConfigName}: the package "cf" for \`cf/config\` is not installed.`,
      'Install the dependencies of the project before the check.',
    );
  }
  return new EdgefitError(`Could not load ${cloudflareConfigName}: ${message}`);
}

interface Evaluated {
  config: unknown;
  worker: unknown;
  readsMode: boolean;
}

/** Runs the config with the context of a production deploy, in the mode `--env` names. */
async function evaluate(file: string, mode: string | undefined): Promise<Evaluated> {
  let readsMode = false;
  const context = {
    isPreview: false,
    get mode(): string | undefined {
      readsMode = true;
      return mode;
    },
  };
  try {
    const loaded = await importConfig(file, [workerImports]);
    if (loaded === undefined) {
      throw new Error('It has no default export.');
    }
    const config = await resolved(loaded, context);
    const worker = isRecord(config) ? await resolved(config.worker, context) : undefined;
    return { config, worker, readsMode };
  } catch (error) {
    throw loadError(error);
  }
}

/**
 * Loads `cloudflare.config.ts` of the root, which runs it and what it imports, but not the Worker.
 * `cf` reads no wrangler config, so this one wins over it, and only the edgefit config turns it off:
 * with `wranglerConfig`, as a path or as `false`.
 */
export async function loadCloudflareConfig(
  root: string,
  options: WorkerdOptions = {},
): Promise<CloudflareConfig | undefined> {
  const file = path.join(root, cloudflareConfigName);
  if (options.wranglerConfig !== undefined || !existsSync(file)) {
    return undefined;
  }
  const vite = usesVite(root);
  // The mode of a production deploy: Vite builds in `production`, and else `cf` gives no mode.
  const mode = namedMode(options) ?? (vite ? 'production' : undefined);
  const { config, worker, readsMode } = await evaluate(file, mode);
  if (!isRecord(config)) {
    return fail('default export', 'a config object', config);
  }
  return { file, ...workerFields(worker), vite, readsMode };
}
