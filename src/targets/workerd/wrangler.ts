import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { parseTOML } from 'confbox';

import { EdgefitError } from '@/errors.ts';
import type { AliasOptions } from '@/resolve/alias.ts';
import { parseJsonc } from '@/targets/jsonc.ts';

export interface WranglerConfig {
  file: string;
  main: string | undefined;
  /** Set by a Cloudflare Pages project, which has no `main`. */
  pagesBuildOutputDir: string | undefined;
  compatibilityDate: string | undefined;
  compatibilityFlags: string[] | undefined;
  /** Set when wrangler deploys the files as they are, as for the output of Cloudflare's Vite plugin. */
  noBundle: boolean;
  /** As written, see `bundlerOptions`. */
  alias: unknown;
  define: unknown;
}

const configNames = ['wrangler.jsonc', 'wrangler.json', 'wrangler.toml'];

const redirectFile = path.join('.wrangler', 'deploy', 'config.json');

/**
 * The config a build wrote for deploying, which `.wrangler/deploy/config.json` points to. Wrangler
 * prefers it to the project's own, and Nitro 3 writes one instead of a config in the root.
 */
function redirectedConfig(root: string): string | undefined {
  const file = path.join(root, redirectFile);
  if (!existsSync(file)) {
    return undefined;
  }
  try {
    const { configPath } = JSON.parse(readFileSync(file, 'utf8')) as { configPath?: unknown };
    const target =
      typeof configPath === 'string' ? path.resolve(path.dirname(file), configPath) : '';
    return existsSync(target) ? target : undefined;
  } catch {
    return undefined;
  }
}

export function findWranglerConfig(root: string): string | undefined {
  return (
    redirectedConfig(root) ??
    configNames.map(name => path.join(root, name)).find(file => existsSync(file))
  );
}

/** A path of the config as a path from the root. Wrangler reads it relative to the config it is written in. */
export function pathFrom(root: string, config: WranglerConfig, value: string): string {
  return path.relative(root, path.resolve(path.dirname(config.file), value));
}

export function mainFrom(root: string, config: WranglerConfig): string | undefined {
  return config.main === undefined ? undefined : pathFrom(root, config, config.main);
}

export function readWranglerConfig(file: string): WranglerConfig {
  const text = readFileSync(file, 'utf8');
  let raw: unknown;
  if (file.endsWith('.toml')) {
    try {
      raw = parseTOML(text);
    } catch (error) {
      throw new Error(`Could not parse ${file}: ${(error as Error).message}`, { cause: error });
    }
  } else {
    raw = parseJsonc(text, file);
  }
  const config = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const flags = config.compatibility_flags;
  return {
    file,
    main: typeof config.main === 'string' ? config.main : undefined,
    pagesBuildOutputDir:
      typeof config.pages_build_output_dir === 'string' ? config.pages_build_output_dir : undefined,
    compatibilityDate:
      typeof config.compatibility_date === 'string' ? config.compatibility_date : undefined,
    compatibilityFlags: Array.isArray(flags)
      ? flags.filter((flag): flag is string => typeof flag === 'string')
      : undefined,
    noBundle: config.no_bundle === true,
    alias: config.alias,
    define: config.define,
  };
}

/** A table of strings, checked as wrangler checks it: wrangler does not build with another value. */
function stringTable(file: string, field: string, value: unknown): Record<string, string> {
  if (value === undefined) {
    return {};
  }
  if (typeof value !== 'object' || value === null) {
    throw new EdgefitError(
      `${file}: "${field}" should be an object but got ${JSON.stringify(value)}.`,
    );
  }
  for (const [key, item] of Object.entries(value)) {
    if (typeof item !== 'string') {
      const got = JSON.stringify(item);
      throw new EdgefitError(`${file}: "${field}.${key}" should be a string but got ${got}.`);
    }
  }
  return value as Record<string, string>;
}

/** The value of a `define` of `process.env.NODE_ENV`, when it is a string. */
function stringValue(text: string | undefined): string | undefined {
  try {
    const value: unknown = JSON.parse(text ?? '');
    return typeof value === 'string' ? value : undefined;
  } catch {
    return undefined;
  }
}

export interface BundlerOptions {
  alias?: AliasOptions | undefined;
  define?: Record<string, string> | undefined;
  /** `production`, or what the `define` of the config says. */
  nodeEnv: string | undefined;
  /** Set when `nodeEnv` comes from the config. */
  nodeEnvFrom?: string | undefined;
  /** The fields that change the check, such as `alias and define`. */
  used: string | undefined;
}

/**
 * What wrangler gives to its bundler. It gives nothing with `no_bundle`, nor for a Pages project,
 * whose build ignores both fields. `found` says that edgefit looked for the config itself.
 */
export function bundlerOptions(
  root: string,
  config: WranglerConfig | undefined,
  found: boolean,
): BundlerOptions {
  const none = { nodeEnv: 'production', used: undefined };
  // A Pages build does not read the fields at all, so a wrong value does not stop it.
  if (config === undefined || config.pagesBuildOutputDir !== undefined) {
    return none;
  }
  const file = path.relative(root, config.file);
  const alias = stringTable(file, 'alias', config.alias);
  const define = stringTable(file, 'define', config.define);
  if (config.noBundle) {
    return none;
  }
  // With the config of a build, a relative alias still starts at the project's own folder.
  const redirected = found && redirectedConfig(root) === config.file;
  const base = redirected ? root : path.dirname(config.file);
  const nodeEnvText = define['process.env.NODE_ENV'];
  const hasAlias = Object.keys(alias).length > 0;
  const hasDefine = Object.keys(define).length > 0;
  const used = [...(hasAlias ? ['alias'] : []), ...(hasDefine ? ['define'] : [])].join(' and ');
  return {
    alias: hasAlias ? { entries: alias, base } : undefined,
    define: hasDefine ? define : undefined,
    nodeEnv: nodeEnvText === undefined ? 'production' : stringValue(nodeEnvText),
    nodeEnvFrom: nodeEnvText === undefined ? undefined : `from the define of ${file}`,
    used: used || undefined,
  };
}
