import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

import { check } from '@/core/check.ts';
import type { Finding, TargetKey } from '@/types.ts';
import { fixture } from '~/helpers.ts';

async function findingsOf(root: string, target: TargetKey): Promise<Finding[]> {
  const result = await check({ root, config: { entry: 'main.ts', targets: [target] } });
  return result.reports.flatMap(report => report.findings);
}

/** The Cloudflare page of each fix, by API. */
function pagesOf(findings: readonly Finding[]): Record<string, string | undefined> {
  return Object.fromEntries(
    findings.map(finding => [
      finding.api,
      finding.suggestion?.source.replace('https://developers.cloudflare.com/workers/', ''),
    ]),
  );
}

function source(text: string): string {
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-deno-move-'));
  mkdirSync(root, { recursive: true });
  writeFileSync(path.join(root, 'main.ts'), text);
  return root;
}

describe('the move of a Deno project to Workers', () => {
  it('gives a fix for each finding of the sample project', async () => {
    const findings = await findingsOf(fixture('deno-move-app'), 'workerd');

    expect(pagesOf(findings)).toEqual({
      'Deno.openKv': 'platform/storage-options/',
      'Deno.cron': 'configuration/cron-triggers/',
      'Deno.serve': 'runtime-apis/handlers/fetch/',
      'Deno.env.get': 'runtime-apis/nodejs/process/',
      'Deno.readTextFile': 'wrangler/configuration/',
      'Deno.upgradeWebSocket': 'examples/websockets/',
    });
  });

  it('has nothing to report on deno', async () => {
    expect(await findingsOf(fixture('deno-move-app'), 'deno')).toEqual([]);
  });

  it('gives a fix for the other uses of the APIs', async () => {
    const root = source(
      [
        'const all = Deno.env.toObject();',
        "Deno.env.set('A', 'b');",
        "const file = Deno.readFileSync('a.bin');",
        "const text = Deno.readTextFileSync('a.txt');",
        "const command = new Deno.Command('ls');",
        'export default { all, file, text, command };',
      ].join('\n'),
    );

    const findings = await findingsOf(root, 'workerd');

    expect(pagesOf(findings)).toEqual({
      'Deno.env.toObject': 'runtime-apis/nodejs/process/',
      'Deno.env.set': 'runtime-apis/nodejs/process/',
      'Deno.readFileSync': 'wrangler/configuration/',
      'Deno.readTextFileSync': 'wrangler/configuration/',
      'Deno.Command': 'runtime-apis/nodejs/',
    });
  });
});
