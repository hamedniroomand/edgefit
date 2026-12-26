import type { LookupResult } from '@/data/dump.ts';
import { loadTargetData } from '@/targets/target-data.ts';
import type { Target } from '@/targets/target.ts';
import type { ApiRef, WorkerdOptions } from '@/types.ts';

import type { CloudflareConfig } from './cloudflare-config.ts';
import { workerdEntries } from './entries.ts';
import { openOptions } from './gates.ts';
import { readProject } from './project.ts';
import {
  assumedNotes,
  checkSettings,
  fixWithCloudflareKeys,
  settingsNotes,
  withCloudflareKeys,
} from './settings.ts';
import type { DataSettings } from './settings.ts';
import { openStartup } from './startup.ts';

export const workerdConditions = ['workerd', 'worker', 'browser'];

export function createWorkerdTarget(
  root: string,
  options: WorkerdOptions = {},
  cloudflare?: CloudflareConfig,
): Target {
  const { index, matrixSource, description, globals } = loadTargetData('workerd');
  const dataSettings = matrixSource.settings?.workerd as DataSettings;
  const project = readProject(root, options, dataSettings, cloudflare);
  const { wrangler, settings, assumed, wranglerFile } = project;
  const find = (api: ApiRef): LookupResult =>
    checkSettings(api, settings) ?? openStartup(openOptions(index.lookup(api), settings), settings);
  const lookup = (api: ApiRef): LookupResult =>
    cloudflare === undefined ? find(api) : fixWithCloudflareKeys(find(api));
  const notes = settingsNotes(settings, dataSettings);

  return {
    info: {
      key: 'workerd',
      platform: 'Cloudflare Workers',
      conditions: workerdConditions,
      data: description,
      settings: project.description,
      notes: [
        ...assumedNotes(assumed, settings, wranglerFile),
        ...(cloudflare === undefined ? notes : notes.map(note => withCloudflareKeys(note))),
        ...project.notes,
      ],
    },
    runtimes: ['workerd'],
    runtimeSchemes: ['cloudflare'],
    // wrangler bundles with esbuild, unless the config turns that off.
    failsBuildOnMissing: wrangler?.noBundle !== true,
    urlImportError: '"No such module"',
    resolvePlatform: 'browser',
    // A Worker holds the modules of its bundle, without the other files of its packages.
    hasPackageFiles: false,
    ...project.bundler,
    entries: workerdEntries(root, wrangler),
    globals,
    globalScopeGlobals: new Set(index.calledGlobals()),
    hasGlobal: name => index.globalNames().includes(name),
    lookup,
    hasProblemsBelow: api =>
      checkSettings(api, settings) !== undefined || index.hasProblemsBelow(api),
  };
}
