import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { staleNote } from '@/built/stale.ts';
import { readVercelOutput } from '@/built/vercel-output.ts';
import type { LookupResult } from '@/data/dump.ts';
import { detectEntries } from '@/targets/entries.ts';
import { loadTargetData } from '@/targets/target-data.ts';
import type { Target } from '@/targets/target.ts';
import type { ApiRef } from '@/types.ts';

import { findVercelSources } from './entries.ts';

// Next.js resolves Edge code with `edge-light` and `browser`, then `import` and `default`
// (crates/next-core/src/next_edge/context.rs); `@vercel/node`'s dev server does the same with
// esbuild's `platform: 'browser'`. Neither adds `worker`.
export const vercelEdgeConditions = ['edge-light', 'module'];

const outputDirectory = '.vercel/output';

const notAllowed: LookupResult = {
  status: 'unsupported',
  note: 'does not exist on the target',
  absent: true,
};

/**
 * The docs list `process.env` among the globals, and `node:process` is not one of the allowed
 * modules. The extractor reads both as the `process` module, so a reference that came from the
 * global is looked up as a global. One that came from an import has nothing to match: Next.js
 * replaces the module with a stand-in that throws when it is read.
 */
function isProcessImport(api: ApiRef): boolean {
  return api.module === 'process' && api.global !== true;
}

function toVercelRef(api: ApiRef): ApiRef {
  return api.module === 'process' && api.global === true
    ? { module: '*globals*', path: ['process', ...api.path] }
    : api;
}

/** The entries of the project, or of its build output. */
function vercelEntries(
  root: string,
  { entries, label }: ReturnType<typeof findVercelSources>,
  output: ReturnType<typeof readVercelOutput>,
): Target['entries'] {
  return detectEntries(
    [
      { label, guessed: false, find: () => entries },
      {
        label: `${outputDirectory} (build output)`,
        guessed: false,
        built: true,
        find: () => output.files,
        notes: files => [
          ...staleNote(root, files, entries),
          ...output.unreadable.map(
            file => `${file} could not be read, so that function was skipped.`,
          ),
        ],
      },
    ],
    false,
  );
}

/** With `experimental.urlImports`, Next.js bundles a module from a URL, so the import can work. */
function bundlesUrls(root: string): boolean {
  return ['js', 'mjs', 'cjs', 'ts', 'mts'].some(extension => {
    const file = path.join(root, `next.config.${extension}`);
    return existsSync(file) && readFileSync(file, 'utf8').includes('urlImports');
  });
}

export function createVercelEdgeTarget(root: string): Target {
  const { index, matrixSource, description, globals } = loadTargetData('vercel-edge');
  const docsDate = matrixSource.versions['vercel-edge'] ?? 'unknown';
  const sources = findVercelSources(root);
  const output = readVercelOutput(root, outputDirectory);
  return {
    info: {
      key: 'vercel-edge',
      platform: 'Vercel Edge',
      conditions: vercelEdgeConditions,
      data: description,
      settings: `Vercel Edge runtime as documented on ${docsDate}`,
      notes: [
        `Based on Vercel's Edge runtime documentation (${docsDate}) and runtime-compat-data, corrected by edgefit's production witness where middleware and edge functions differ. ` +
          'Anything the documentation does not list is reported as missing. An API that only one of the two has is reported as missing, and its note names the one that has it.',
        'The Vercel documentation says: "Routing Middleware for TypeScript and JavaScript runs on Node.js by default."',
        'Export conditions follow the Next.js resolver; Edge Functions outside Next.js may resolve `module` differently.',
        'Importing a Node.js module Vercel lacks is not reported, only reading from it: Next.js replaces it with a stand-in that throws when it is used (globalThis.__import_unsupported, next 16.3.8, webpack build). Outside Next.js an import alone may fail.',
        "A `require` call left for runtime is not allowed on Vercel's Edge runtime. edgefit reports `require(<expression>)` as an error. A static `require` is bundled and is not reported.",
        ...sources.notes,
      ],
    },
    runtimes: ['vercel-edge'],
    runtimeSchemes: [],
    urlImportError: bundlesUrls(root) ? undefined : '"Native module not found"',
    resolvePlatform: 'browser',
    // An Edge function holds its bundle, without the other files of its packages.
    hasPackageFiles: false,
    nodeEnv: 'production',
    entries: vercelEntries(root, sources, output),
    lazyNodeImports: true,
    globals,
    hasGlobal: name => index.globalNames().includes(name),
    lookup: api => (isProcessImport(api) ? notAllowed : index.lookup(toVercelRef(api))),
    hasProblemsBelow: api => isProcessImport(api) || index.hasProblemsBelow(toVercelRef(api)),
  };
}
