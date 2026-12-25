import path from 'node:path';

import type { WorkerdOptions } from '@/types.ts';

import { namedMode } from './cloudflare-config.ts';
import type { CloudflareConfig } from './cloudflare-config.ts';
import { cloudflareNotes, settingsOf } from './cloudflare-project.ts';
import { environmentsNote, selectEnvironment } from './environment.ts';
import type { AssumedSettings, DataSettings, WorkerdSettings } from './settings.ts';
import {
  bundlerOptions,
  findWranglerConfig,
  isRedirected,
  readWranglerConfig,
} from './wrangler.ts';
import type { BundlerOptions, WranglerConfig } from './wrangler.ts';

function loadWrangler(
  root: string,
  option: WorkerdOptions['wranglerConfig'],
): WranglerConfig | undefined {
  if (option === false) {
    return undefined;
  }
  const file = option === undefined ? findWranglerConfig(root) : path.resolve(root, option);
  return file === undefined ? undefined : readWranglerConfig(file);
}

function resolveSettings(
  root: string,
  options: WorkerdOptions,
  wrangler: WranglerConfig | undefined,
  defaults: DataSettings,
  /** The environment or the mode that was asked for, as the report names it. */
  selected: string | undefined,
): { settings: WorkerdSettings; assumed: AssumedSettings } {
  const date = options.compatibilityDate ?? wrangler?.compatibilityDate;
  // A wrangler config without flags enables none; only a missing config falls back to the data.
  const flags =
    options.compatibilityFlags ??
    wrangler?.compatibilityFlags ??
    (wrangler === undefined ? undefined : []);
  let origin = 'the compatibility data defaults (no wrangler config found)';
  if (options.compatibilityDate !== undefined || options.compatibilityFlags !== undefined) {
    origin = 'the edgefit config';
  } else if (wrangler !== undefined) {
    origin = path.relative(root, wrangler.file);
  }
  return {
    settings: {
      compatibilityDate: date ?? defaults.compatibilityDate,
      compatibilityFlags: flags ?? defaults.compatibilityFlags,
      origin: selected === undefined ? origin : `${origin}, ${selected}`,
    },
    assumed: { date: date === undefined, flags: flags === undefined },
  };
}

export interface WorkerdProject {
  /** The config that was read, also for `cloudflare.config.ts`. */
  wrangler: WranglerConfig | undefined;
  /** That config as a path from the root. */
  wranglerFile: string | undefined;
  settings: WorkerdSettings;
  assumed: AssumedSettings;
  bundler: Omit<BundlerOptions, 'used'>;
  /** The settings as the report shows them. */
  description: string;
  /** About the environments of the config. */
  notes: string[];
}

/** How the report names the environment: the one that was asked for, or that of the build. */
function environmentLabel(
  name: string | undefined,
  wrangler: WranglerConfig | undefined,
): string | undefined {
  if (name !== undefined) {
    return `env ${name}`;
  }
  const built = wrangler?.targetEnvironment;
  return built === undefined ? undefined : `built for env ${built}`;
}

interface Source {
  wrangler: WranglerConfig | undefined;
  selected: string | undefined;
  /** Whether edgefit looked for the config itself. */
  found: boolean;
  notes: string[];
}

function wranglerSource(root: string, options: WorkerdOptions, defaults: DataSettings): Source {
  const read = loadWrangler(root, options.wranglerConfig);
  const found = options.wranglerConfig === undefined;
  const redirected = read !== undefined && isRedirected(root, read, found);
  const { wrangler, name, notes } = selectEnvironment(root, read, options.environment, redirected);
  if (name === undefined && wrangler !== undefined && !redirected) {
    const note = environmentsNote(root, wrangler, {
      date: options.compatibilityDate,
      flags: options.compatibilityFlags,
      defaultDate: defaults.compatibilityDate,
    });
    notes.push(...(note === undefined ? [] : [note]));
  }
  return { wrangler, selected: environmentLabel(name, wrangler), found, notes };
}

/** `cloudflare.config.ts` has modes, and `--env` names one. An empty name is the default mode. */
function cloudflareSource(
  root: string,
  options: WorkerdOptions,
  cloudflare: CloudflareConfig,
): Source {
  const name = namedMode(options);
  return {
    wrangler: settingsOf(cloudflare),
    selected: name === undefined ? undefined : `mode ${name}`,
    found: true,
    notes: cloudflareNotes(root, cloudflare, name),
  };
}

/**
 * What the config of the project and the edgefit config say about the project. The config is
 * `cloudflare` when it was loaded, else the wrangler config.
 */
export function readProject(
  root: string,
  options: WorkerdOptions,
  defaults: DataSettings,
  cloudflare?: CloudflareConfig,
): WorkerdProject {
  const { wrangler, selected, found, notes } =
    cloudflare === undefined
      ? wranglerSource(root, options, defaults)
      : cloudflareSource(root, options, cloudflare);
  const { settings, assumed } = resolveSettings(root, options, wrangler, defaults, selected);
  const wranglerFile = wrangler === undefined ? undefined : path.relative(root, wrangler.file);
  const { used, ...bundler } = bundlerOptions(root, wrangler, found);
  const flags = settings.compatibilityFlags.join(', ') || 'none';
  const bundled = used === undefined ? '' : `, ${used} from ${wranglerFile}`;
  return {
    wrangler,
    wranglerFile,
    settings,
    assumed,
    bundler,
    description: `compatibility_date ${settings.compatibilityDate}, flags: ${flags} (from ${settings.origin})${bundled}`,
    notes,
  };
}
