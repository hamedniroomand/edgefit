import path from 'node:path';

import { EdgefitError } from '@/errors.ts';

import { inheritableFields, isRecord, pathFrom } from './wrangler.ts';
import type { WranglerConfig } from './wrangler.ts';

/** The environments a Pages project has. Pages picks one from the branch it deploys. */
const pagesEnvironments = new Set(['preview', 'production']);

export interface Selection {
  /** The config as wrangler reads it for the environment. */
  wrangler: WranglerConfig | undefined;
  /** The environment, when one is asked for. */
  name: string | undefined;
  notes: string[];
}

/**
 * The config with an environment applied, as wrangler applies it: `main`, the date, the flags and
 * `no_bundle` are inherited, `define` is not, and `alias` and `pages_build_output_dir` are only read
 * at the top level.
 */
function applied(config: WranglerConfig, name: string): WranglerConfig {
  const value = config.environments?.[name];
  const raw = isRecord(value) ? value : {};
  const own = inheritableFields(raw);
  return {
    ...config,
    main: own.main ?? config.main,
    mainField: own.main === undefined ? config.mainField : `env.${name}.main`,
    compatibilityDate: own.compatibilityDate ?? config.compatibilityDate,
    compatibilityFlags: own.compatibilityFlags ?? config.compatibilityFlags,
    noBundle: own.noBundle ?? config.noBundle,
    define: raw.define,
    defineField: `env.${name}.define`,
  };
}

/** A build applies its environment to the config it writes, so no other one can be applied. */
function selectBuilt(file: string, config: WranglerConfig, name: string): Selection {
  // Nitro does not write the field, and wrangler then deploys the config as it is for any name.
  if (config.targetEnvironment === undefined) {
    const note = `${file} was written by a build that does not say its environment, so --env ${name} changes nothing.`;
    return { wrangler: config, name: undefined, notes: [note] };
  }
  if (config.targetEnvironment !== name) {
    throw new EdgefitError(
      `${file} was built for the environment "${config.targetEnvironment}", not "${name}".`,
      `Build with that environment, such as with CLOUDFLARE_ENV=${name} for Cloudflare's Vite plugin, or leave out the environment.`,
    );
  }
  return { wrangler: config, name, notes: [] };
}

/** The config for the environment `name`. `redirected` says that a build wrote the config. */
export function selectEnvironment(
  root: string,
  config: WranglerConfig | undefined,
  name: string | undefined,
  redirected: boolean,
): Selection {
  // An empty name is the top level, as `--env ""` is for wrangler.
  if (name === undefined || name === '') {
    return { wrangler: config, name: undefined, notes: [] };
  }
  if (config === undefined) {
    throw new EdgefitError(
      `The environment "${name}" needs a wrangler config, and none was read.`,
      'Check `--root` and `workerd.wranglerConfig`, or leave out the environment.',
    );
  }
  const file = path.relative(root, config.file);
  const pages = config.pagesBuildOutputDir !== undefined;
  if (!pages && (redirected || config.targetEnvironment !== undefined)) {
    return selectBuilt(file, config, name);
  }
  if (pages && !pagesEnvironments.has(name)) {
    throw new EdgefitError(
      `${file} is a Pages project, which has only the environments preview and production, not "${name}".`,
    );
  }
  const names = Object.keys(config.environments ?? {});
  if (names.includes(name)) {
    return { wrangler: applied(config, name), name, notes: [] };
  }
  if (pages) {
    const note = `${file} has no env.${name}, so Pages uses the top level for it.`;
    return { wrangler: config, name, notes: [note] };
  }
  // Without an `env` table wrangler only warns and deploys the top level. A wrong name must not pass.
  throw new EdgefitError(
    `${file} has no environment "${name}". It has: ${names.join(', ') || 'none'}.`,
    names.length === 0 ? 'Leave out the environment to check the top level.' : undefined,
  );
}

/** The values of the edgefit config, which win over every environment, and the default date. */
export interface FixedSettings {
  date: string | undefined;
  flags: string[] | undefined;
  defaultDate: string;
}

/** What of a config changes the check, as one text to compare. */
function checked(root: string, config: WranglerConfig, fixed: FixedSettings): string {
  const { main, noBundle, define } = config;
  const bundled = !noBundle && config.pagesBuildOutputDir === undefined;
  return JSON.stringify([
    main === undefined ? null : pathFrom(root, config, main),
    fixed.date ?? config.compatibilityDate ?? fixed.defaultDate,
    (fixed.flags ?? config.compatibilityFlags ?? []).toSorted(),
    noBundle,
    bundled ? Object.entries(define ?? {}).toSorted(([a], [b]) => a.localeCompare(b)) : [],
  ]);
}

/** Tells that environments of the config are checked in another way than the top level. */
export function environmentsNote(
  root: string,
  config: WranglerConfig,
  fixed: FixedSettings,
): string | undefined {
  const top = checked(root, config, fixed);
  const pages = config.pagesBuildOutputDir !== undefined;
  const others = Object.keys(config.environments ?? {}).filter(
    name =>
      (!pages || pagesEnvironments.has(name)) &&
      checked(root, applied(config, name), fixed) !== top,
  );
  if (others.length === 0) {
    return undefined;
  }
  const advice =
    others.length === 1
      ? `Pass --env ${others[0]} to check them.`
      : 'Pass --env <name> to check one of them.';
  return `${path.relative(root, config.file)} sets other values for ${others.join(', ')}. ${advice}`;
}
