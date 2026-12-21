import { readFileSync } from 'node:fs';

import { defineLoader } from 'vitepress';

// The home page draws the package results as spools and stitches. It needs only a few fields, so
// this loader trims the 51 KB results.json down to them. The page-level `results.data.ts` keeps the
// whole file for the package table.

export type SpoolStatus = 'pass' | 'warn' | 'fail' | 'error' | 'unchecked';

export interface SpoolPackage {
  name: string;
  file: string;
  // One entry per target, in the order of `targets`.
  summary: SpoolStatus[];
  verified: boolean[];
}

export interface Spools {
  // The day of the check, as YYYY-MM-DD.
  generatedAt: string;
  edgefit: string;
  targets: string[];
  packages: SpoolPackage[];
}

interface ResultRow {
  name: string;
  file: string;
  summary?: Partial<Record<string, SpoolStatus>>;
  error?: string;
  verified?: Partial<Record<string, string>>;
}

interface Results {
  generatedAt: string;
  edgefit?: string;
  targets: string[];
  packages: ResultRow[];
}

declare const data: Spools | null;
export { data };

// A package that could not be installed or checked has no summary: it counts as `error`, as in the
// package table.
function trim(results: Results): Spools {
  const { targets } = results;
  return {
    generatedAt: results.generatedAt.slice(0, 10),
    edgefit: results.edgefit ?? '',
    targets,
    packages: results.packages.map(row => ({
      name: row.name,
      file: row.file,
      summary: targets.map(target =>
        row.error === undefined ? (row.summary?.[target] ?? 'unchecked') : 'error',
      ),
      verified: targets.map(target => row.verified?.[target] === 'verified'),
    })),
  };
}

// The Docs workflow fetches the weekly results into this file before the build. A local build may
// not have it. The loader output goes through JSON.stringify, so the empty state must be null.
export default defineLoader({
  watch: ['../../../public/packages/results.json'],
  load: ([file]: string[]): Spools | null =>
    file === undefined ? null : trim(JSON.parse(readFileSync(file, 'utf8')) as Results),
});
