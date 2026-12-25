import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { check } from '@/core/check.ts';
import type { TargetReport } from '@/core/check.ts';
import type { WorkerdOptions } from '@/types.ts';

export const entry = 'src/worker.ts';
export const usesFs =
  "import fs from 'node:fs'; export default { fetch: () => fs.readFileSync('x') };";

export const oldSettings = "compatibilityDate: '2024-01-01', compatibilityFlags: []";
export const newSettings = "compatibilityDate: '2026-04-24', compatibilityFlags: ['nodejs_compat']";

/** A `cloudflare.config.ts` with an object as its default export. */
export const objectConfig = (settings: string): string =>
  `export default { worker: { entrypoint: '${entry}', ${settings} } };`;

/** `cf/config` as far as a config uses it: both helpers give back what they get. */
const cfPackage: Record<string, string> = {
  'node_modules/cf/package.json':
    '{ "name": "cf", "type": "module", "exports": { "./config": "./config.js" } }',
  'node_modules/cf/config.js':
    'export const defineConfig = config => config; export const defineWorker = config => config;',
};

/** A project whose entry is not one that edgefit guesses. */
export function project(files: Record<string, string>, withCf = true): string {
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-cf-'));
  const all = { [entry]: usesFs, ...(withCf ? cfPackage : {}), ...files };
  for (const [file, text] of Object.entries(all)) {
    mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  return root;
}

export async function report(root: string, workerd: WorkerdOptions = {}): Promise<TargetReport> {
  const result = await check({ root, config: { workerd } });
  const [first] = result.reports;
  if (first === undefined) {
    throw new Error('No target was checked.');
  }
  return first;
}

export const apis = ({ findings }: TargetReport): string[] => findings.map(finding => finding.api);
