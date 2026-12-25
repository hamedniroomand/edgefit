import { existsSync, statSync } from 'node:fs';
import path from 'node:path';

import { cloudflareConfigName } from './cloudflare-config.ts';
import type { CloudflareConfig } from './cloudflare-config.ts';
import { selectEnvironment } from './environment.ts';
import { findWranglerConfig, isRedirected, readWranglerConfig } from './wrangler.ts';
import type { WranglerConfig } from './wrangler.ts';

// The order in which the two bundlers of `cf` try them.
const viteExtensions = ['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx'];
const wranglerExtensions = ['.tsx', '.ts', '.jsx', '.mts', '.mjs', '.js'];

/**
 * The file of the entry, which `cf` also takes without an extension. A name with no file, such as a
 * virtual module, is kept, so the check says that it cannot resolve it.
 */
function entryFile({ file, main, vite }: CloudflareConfig): string | undefined {
  if (main === undefined) {
    return undefined;
  }
  const target = path.resolve(path.dirname(file), main);
  const extensions = vite ? viteExtensions : wranglerExtensions;
  const candidates = [
    target,
    ...extensions.map(extension => `${target}${extension}`),
    ...extensions.map(extension => path.join(target, `index${extension}`)),
  ];
  const found = candidates.find(
    name => statSync(name, { throwIfNoEntry: false })?.isFile() === true,
  );
  return found ?? main;
}

/** `cloudflare.config.ts` in the form of a wrangler config, which the rest of the target reads. */
export function settingsOf(config: CloudflareConfig): WranglerConfig {
  const { file, compatibilityDate, compatibilityFlags } = config;
  return {
    file,
    main: entryFile(config),
    compatibilityDate,
    compatibilityFlags,
    pagesBuildOutputDir: undefined,
    noBundle: false,
    alias: undefined,
    define: undefined,
    mainField: 'worker.entrypoint',
    defineField: 'define',
    environments: undefined,
    targetEnvironment: undefined,
  };
}

/**
 * The wrangler config that is left next to `cloudflare.config.ts`, with the environment of the
 * mode's name. `undefined` when there is none, or it cannot be read: it is not used.
 */
function unusedWrangler(root: string, mode: string | undefined): WranglerConfig | undefined {
  const file = findWranglerConfig(root);
  if (file === undefined) {
    return undefined;
  }
  try {
    const config = readWranglerConfig(file);
    const named = mode !== undefined && Object.hasOwn(config.environments ?? {}, mode);
    return named
      ? selectEnvironment(root, config, mode, isRedirected(root, config, true)).wrangler
      : config;
  } catch {
    return undefined;
  }
}

function differs(used: CloudflareConfig, other: WranglerConfig): boolean {
  const flags = (values: string[] = []): string => JSON.stringify(values.toSorted());
  return (
    used.compatibilityDate !== other.compatibilityDate ||
    flags(used.compatibilityFlags) !== flags(other.compatibilityFlags)
  );
}

/** What the report says about the files that `cloudflare.config.ts` leaves out. */
export function cloudflareNotes(
  root: string,
  config: CloudflareConfig,
  mode: string | undefined,
): string[] {
  const notes: string[] = [];
  const other = unusedWrangler(root, mode);
  if (other !== undefined && differs(config, other)) {
    const file = path.relative(root, other.file);
    notes.push(
      `${file} has another compatibility_date or other flags than ${cloudflareConfigName}. ` +
        `cf reads only ${cloudflareConfigName}, so ${file} is not used. To check it, set \`workerd.wranglerConfig\`.`,
    );
  }
  // `cf migrate` moves `alias` and `define` there. Vite does not read it.
  if (!config.vite && existsSync(path.join(root, 'wrangler.config.ts'))) {
    notes.push(
      'wrangler.config.ts is not read, so its alias, define and noBundle are not applied. ' +
        'For a module that an alias replaces, add an `ignore` rule, or set `workerd.wranglerConfig` to a wrangler config with that alias.',
    );
  }
  if (mode !== undefined && !config.readsMode) {
    notes.push(`${cloudflareConfigName} does not read the mode, so --env ${mode} changes nothing.`);
  }
  return notes;
}
