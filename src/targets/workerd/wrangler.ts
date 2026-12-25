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
  /** Where `main` and `define` are written, such as `env.production.define`. */
  mainField: string;
  defineField: string;
  /** The `env` table as written, see `selectEnvironment`. */
  environments: Record<string, unknown> | undefined;
  /** The environment a build wrote this config for. */
  targetEnvironment: string | undefined;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringOf(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

export interface InheritableFields {
  main: string | undefined;
  compatibilityDate: string | undefined;
  compatibilityFlags: string[] | undefined;
  noBundle: boolean | undefined;
}

/** The fields an environment inherits from the top level, as far as `raw` sets them. */
export function inheritableFields(raw: Record<string, unknown>): InheritableFields {
  const flags = raw.compatibility_flags;
  return {
    main: stringOf(raw.main),
    compatibilityDate: stringOf(raw.compatibility_date),
    compatibilityFlags: Array.isArray(flags)
      ? flags.filter((flag): flag is string => typeof flag === 'string')
      : undefined,
    noBundle: typeof raw.no_bundle === 'boolean' ? raw.no_bundle : undefined,
  };
}

export const wranglerConfigNames = ['wrangler.jsonc', 'wrangler.json', 'wrangler.toml'];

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
    wranglerConfigNames.map(name => path.join(root, name)).find(file => existsSync(file))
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
  const config = isRecord(raw) ? raw : {};
  const fields = inheritableFields(config);
  return {
    file,
    ...fields,
    pagesBuildOutputDir: stringOf(config.pages_build_output_dir),
    noBundle: fields.noBundle === true,
    alias: config.alias,
    define: config.define,
    mainField: 'main',
    defineField: 'define',
    environments: isRecord(config.env) ? config.env : undefined,
    targetEnvironment: stringOf(config.targetEnvironment),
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

/** Whether the config is the one a build wrote. `found` says that edgefit looked for it itself. */
export function isRedirected(root: string, config: WranglerConfig, found: boolean): boolean {
  return found && redirectedConfig(root) === config.file;
}

/**
 * What wrangler gives to its bundler. It gives nothing with `no_bundle`, nor for a Pages project,
 * whose build ignores both fields. `found` is as for `isRedirected`.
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
  const define = stringTable(file, config.defineField, config.define);
  if (config.noBundle) {
    return none;
  }
  // With the config of a build, a relative alias still starts at the project's own folder.
  const base = isRedirected(root, config, found) ? root : path.dirname(config.file);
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
