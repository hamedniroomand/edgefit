import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { check } from '@/core/check.ts';
import type { TargetReport } from '@/core/check.ts';
import type { TargetKey } from '@/types.ts';

export const handler = (body: string): string =>
  `export default { async fetch() { ${body}; return new Response('ok') } };\n`;
export const top = (body: string): string => `${body};\n${handler('')}`;

export interface Settings {
  target?: TargetKey;
  date?: string;
  flags?: string[];
}

export async function report(
  files: string | Record<string, string>,
  { target = 'workerd', date = '2026-12-01', flags = [] }: Settings = {},
): Promise<TargetReport> {
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-startup-'));
  const all = typeof files === 'string' ? { 'index.js': files } : files;
  for (const [file, text] of Object.entries(all)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  const workerd = { wranglerConfig: false as const, compatibilityDate: date };
  const { reports } = await check({
    root,
    config: {
      targets: [target],
      entry: 'index.js',
      workerd: { ...workerd, compatibilityFlags: flags },
    },
  });
  const [found] = reports;
  if (found === undefined) {
    throw new Error('no report');
  }
  return found;
}

export async function apis(
  files: string | Record<string, string>,
  settings?: Settings,
): Promise<string[]> {
  const { findings } = await report(files, settings);
  return findings.map(finding => finding.api);
}
