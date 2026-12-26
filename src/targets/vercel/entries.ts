import { existsSync } from 'node:fs';
import path from 'node:path';

import { globFiles } from '@/targets/glob-files.ts';

import { skippedMiddleware } from './middleware.ts';
import { edgeRuntimes, readRuntimeSetting } from './runtime-config.ts';

const middlewareNames = ['middleware', 'src/middleware'].flatMap(base =>
  ['ts', 'js', 'mts', 'mjs'].map(extension => `${base}.${extension}`),
);

const middlewareLabel = 'middleware.{ts,js,mts,mjs}';

function findMiddleware(root: string): string | undefined {
  return middlewareNames.find(name => existsSync(path.join(root, name)));
}

const routeFiles = '*.{ts,tsx,js,jsx,mts,mjs}';
const routePatterns = ['', 'src/'].flatMap(base => [
  `${base}api/**/${routeFiles}`,
  `${base}pages/api/**/${routeFiles}`,
  `${base}app/**/route.{ts,tsx,js,jsx,mts,mjs}`,
]);
const routesLabel =
  "api/**, pages/api/** and app/**/route.* (also under src/) that set runtime 'edge'";

/** Route files run on Node.js unless they pick the Edge runtime, so only those that do are entries. */
function findEdgeRoutes(root: string): string[] {
  const files = new Set(routePatterns.flatMap(pattern => globFiles(root, pattern)));
  return [...files]
    .filter(file => edgeRuntimes.has(readRuntimeSetting(path.join(root, file)) ?? ''))
    .sort();
}

export interface Entry {
  entries: string[];
  /** What was searched, with the reason when a file was found and skipped. */
  label: string;
  notes: string[];
}

/**
 * The middleware file, unless it does not run on the Edge runtime (see `skippedMiddleware`).
 * Edge routes come with it, since Vercel deploys each one as its own function.
 */
export function findVercelSources(root: string): Entry {
  const middleware = findMiddleware(root);
  const routes = findEdgeRoutes(root);
  const skipped = middleware === undefined ? undefined : skippedMiddleware(root, middleware);
  if (skipped !== undefined) {
    return {
      entries: routes,
      label: `${middlewareLabel} (skipped: ${skipped.reason}), ${routesLabel}`,
      notes: [skipped.note],
    };
  }
  return {
    entries: [...(middleware === undefined ? [] : [middleware]), ...routes],
    label: `${middlewareLabel}, ${routesLabel}`,
    notes: [],
  };
}
