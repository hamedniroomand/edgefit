import { existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

import type { CliIo } from '@/cli/io.ts';
import { displayApi } from '@/data/builtins.ts';
import type { LookupResult } from '@/data/dump.ts';
import { EdgefitError } from '@/errors.ts';
import { extractUsages } from '@/extract/index.ts';
import type { Target } from '@/targets/index.ts';
import type { ApiRef, Finding, Usage } from '@/types.ts';

export const fixturesDirectory = path.join(import.meta.dirname, 'fixtures');

export function fixture(name: string): string {
  return path.join(fixturesDirectory, name);
}

/** Apps with real installed packages: see `apps/README.md`. */
export function sampleApp(name: string): string {
  return path.join(import.meta.dirname, '../apps', name);
}

/**
 * Whether the sample apps' packages are installed: `vp install` in `apps/`. CI always installs
 * them, so a missing install there is an error. A local run without them skips.
 */
export function sampleAppsInstalled(): boolean {
  const installed = existsSync(path.join(sampleApp('known-bad'), 'node_modules'));
  if (!installed && process.env.CI !== undefined) {
    throw new Error('The sample apps are not installed. Run: vp install (in apps/)');
  }
  return installed;
}

/**
 * Whether a sample app has been built by its framework or platform CLI. CI builds them in their
 * own job, so a build that is not there is a skip, not an error. See `apps/README.md`.
 */
export function sampleAppBuilt(name: string, output: string): boolean {
  return existsSync(path.join(sampleApp(name), output));
}

const defaultGlobals = new Set([
  'process',
  'Buffer',
  'global',
  'globalThis',
  'self',
  'BroadcastChannel',
]);

function runtimeTags(usage: Usage): string {
  return (usage.runtimes ?? [])
    .map(({ runtime, present }) => ` [${present ? '' : 'not '}${runtime}]`)
    .join('');
}

/** A failed check as `[unless a, b]`: the code runs unless all of `a` and `b` hold. */
function failedTags(usage: Usage): string {
  return (usage.failedChecks ?? [])
    .map(conditions => {
      const facts = conditions.map(condition => {
        const not = condition.present ? '' : 'no ';
        if (condition.kind === 'runtime') {
          return `${not}${condition.runtime}`;
        }
        return condition.kind === 'global'
          ? `${not}global ${condition.name}`
          : `${not}${displayApi(condition.ref.module, condition.ref.path)}`;
      });
      return ` [unless ${facts.join(', ')}]`;
    })
    .join('');
}

function globalTags(usage: Usage): string {
  return (usage.globals ?? [])
    .map(({ name, present }) => ` [${present ? 'has' : 'no'} ${name}]`)
    .join('');
}

function optionTag(usage: Usage): string {
  return usage.options === undefined ? '' : ` [option ${usage.options.join(' ')}]`;
}

function polyfillTag(usage: Usage): string {
  const names = usage.polyfills?.map(polyfill =>
    polyfill.global === true ? polyfill.module : polyfill.path.join('.'),
  );
  return names === undefined ? '' : ` [polyfill ${names.join(' ')}]`;
}

/** Extracts usages from a snippet as compact `kind display` strings. */
export function usagesOf(
  source: string,
  file = 'src/input.ts',
  globals: ReadonlySet<string> = defaultGlobals,
  options: {
    lazyNodeImports?: boolean;
    keepUnusedImports?: boolean;
    nodeEnv?: string | undefined;
    loadOnlyGlobals?: ReadonlySet<string>;
  } = {},
): string[] {
  return extractUsages(file, source, { globals, nodeEnv: 'production', ...options }).map(
    usage =>
      `${usage.kind} ${usage.display}${usage.guarded === true ? ' [guarded]' : ''}${usage.afterLoad === true ? ' [after load]' : ''}${polyfillTag(usage)}${runtimeTags(usage)}${failedTags(usage)}${optionTag(usage)}${usage.atLoad === true ? ' [at load]' : ''}${usage.bare === true ? ' [bare]' : ''}`,
  );
}

/** The global conditions of each usage, as `has X` or `no X`, with the others left out. */
export function globalsOf(source: string, globals: ReadonlySet<string> = defaultGlobals): string[] {
  return extractUsages('src/input.ts', source, {
    globals,
    nodeEnv: 'production',
  }).map(usage => `${usage.display}${globalTags(usage)}`);
}

export interface CapturedIo extends CliIo {
  output: () => string;
  errors: () => string;
}

export function captureIo(cwd: string): CapturedIo {
  let output = '';
  let errors = '';
  return {
    cwd,
    color: false,
    stdout: (text): void => {
      output += text;
    },
    stderr: (text): void => {
      errors += text;
    },
    output: () => output,
    errors: () => errors,
  };
}

export function makeFinding(api: string, parts: Partial<Finding> = {}): Finding {
  return {
    category: 'unsupported',
    level: 'error',
    api,
    target: 'workerd',
    message: `${api} is unsupported`,
    detail: 'is unsupported',
    package: undefined,
    location: { file: 'src/index.ts', line: 1, column: 1 },
    otherLocations: [],
    chain: ['src/index.ts'],
    ...parts,
  };
}

/** A target whose lookups come from `results`, keyed by `module.path` (`fs.watch`). */
export function stubTarget(
  results: Record<string, LookupResult> = {},
  problemsBelow: readonly string[] = [],
  globals: readonly string[] = [],
): Target {
  const keyOf = (api: ApiRef): string => [api.module, ...api.path].join('.');
  return {
    info: {
      key: 'workerd',
      platform: 'stub',
      conditions: [],
      data: 'stub',
      settings: 'stub',
      notes: [],
    },
    runtimes: ['workerd'],
    runtimeSchemes: [],
    resolvePlatform: 'node',
    nodeEnv: undefined,
    entries: { exact: undefined, guess: undefined, searched: [], shared: true },
    globals: new Set(),
    hasGlobal: name => globals.includes(name),
    lookup: api => results[keyOf(api)] ?? { status: 'supported' },
    hasProblemsBelow: api => problemsBelow.includes(keyOf(api)),
  };
}

export function makeUsage(api: ApiRef | undefined, parts: Partial<Usage> = {}): Usage {
  return {
    kind: 'api',
    api,
    display: api === undefined ? 'dynamic' : `node:${[api.module, ...api.path].join('.')}`,
    location: { file: 'src/index.ts', line: 1, column: 1 },
    ...parts,
  };
}

/** The user error a run fails with, for asserting on its message and hint. */
export async function edgefitError(run: Promise<unknown>): Promise<EdgefitError> {
  try {
    await run;
  } catch (error) {
    if (error instanceof EdgefitError) {
      return error;
    }
    throw error;
  }
  throw new Error('expected the run to fail with an EdgefitError');
}

/** The time limit of a test that runs the package flow, which packs and installs a package. The apps project uses the same limit. */
export const packageFlowTimeout = 30_000;
