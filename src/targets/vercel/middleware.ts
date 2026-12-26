import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { readPackageJson } from '@/targets/entry-sources.ts';

import { edgeRuntimes, readRouteSettings } from './runtime-config.ts';
import type { RouteSettings } from './runtime-config.ts';

const nextConfigs = ['js', 'mjs', 'cjs', 'ts', 'mts'].map(extension => `next.config.${extension}`);

const dependencyFields = [
  'dependencies',
  'devDependencies',
  'peerDependencies',
  'optionalDependencies',
];

// From this date `@vercel/node` 44.0.0 can give Routing Middleware the Node.js runtime by
// default (`resolveMiddlewareRuntime`). An older project keeps the Edge runtime.
const nodeDefaultSince = Date.parse('2026-09-01T00:00:00Z');

/** A field of a broken manifest can be a string or a number, and `in` throws on both. */
function hasKey(value: unknown, key: string): boolean {
  return typeof value === 'object' && value !== null && key in value;
}

/**
 * Every sign counts: a Next.js app taken for another project would lose the check of its
 * middleware, and the other mistake only gives findings to dismiss.
 */
function isNextProject(root: string, { importsNext }: RouteSettings): boolean {
  const manifest = readPackageJson(root) as Record<string, unknown> | undefined;
  return (
    importsNext ||
    dependencyFields.some(field => hasKey(manifest?.[field], 'next')) ||
    nextConfigs.some(name => existsSync(path.join(root, name)))
  );
}

/** When the Vercel project was made, if `vercel pull` left its settings here. */
function projectCreatedAt(root: string): number | undefined {
  try {
    const file = readFileSync(path.join(root, '.vercel/project.json'), 'utf8');
    const { settings } = JSON.parse(file) as { settings?: { createdAt?: unknown } };
    return typeof settings?.createdAt === 'number' ? settings.createdAt : undefined;
  } catch {
    return undefined;
  }
}

export interface Skipped {
  /** For the list of what was searched, which is all the report has when nothing else is found. */
  reason: string;
  note: string;
}

function skippedForNodejs(file: string): Skipped {
  return {
    reason: `${file} sets runtime 'nodejs', so the Edge runtime does not run it`,
    note: `${file} sets runtime 'nodejs', so it does not run on Vercel's Edge runtime. The vercel-edge target does not apply to it.`,
  };
}

/** `@vercel/node` stops the build with `unsupported "runtime" value in config`. */
function skippedForUnknown(file: string, runtime: string): Skipped {
  const why = `sets runtime '${runtime}', which Vercel does not accept. Set 'edge' or 'nodejs'`;
  return { reason: `${file} ${why}`, note: `${file} is not checked: it ${why}.` };
}

/** Without Next.js and without a runtime in the file, the default of Vercel decides. */
function skippedByDefault(root: string, file: string): Skipped | undefined {
  const created = projectCreatedAt(root);
  if (created !== undefined && created < nodeDefaultSince) {
    return undefined;
  }
  const older =
    created === undefined
      ? ' A project created before 2026-09-01 may still run it on the Edge runtime.'
      : '';
  const why = `sets no runtime, and Vercel's documentation says Routing Middleware then runs on Node.js.${older} Pass \`--entry ${file}\` to check it for the Edge runtime`;
  return {
    reason: `${file} ${why}`,
    note: `edgefit does not take ${file} as an entry by itself: it ${why}.`,
  };
}

/**
 * Why the middleware file is not an entry, or `undefined` when it is one. Next.js builds it for
 * the Edge runtime unless it sets 'nodejs' (read in next 15.5.31 and 16.5.3, and built). Without
 * Next.js the file runs on Node.js by default, and Vercel reads only `config.runtime`.
 */
export function skippedMiddleware(root: string, file: string): Skipped | undefined {
  const settings = readRouteSettings(path.join(root, file));
  const next = isNextProject(root, settings);
  const runtime = next ? (settings.segment ?? settings.config) : settings.config;
  if (runtime === 'nodejs') {
    return skippedForNodejs(file);
  }
  // `export const runtime = 'edge'` does nothing without Next.js, but it says what the file is for.
  if (next || edgeRuntimes.has(runtime ?? settings.segment ?? '')) {
    return undefined;
  }
  if (runtime !== undefined) {
    return skippedForUnknown(file, runtime);
  }
  return skippedByDefault(root, file);
}
