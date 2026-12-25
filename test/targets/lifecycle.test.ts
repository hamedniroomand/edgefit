import { describe, expect, it } from 'vite-plus/test';

import { run } from '@/cli/run.ts';
import { targetKeys } from '@/targets/index.ts';
import { lifecycleText, readLifecycles } from '@/targets/lifecycle.ts';
import type { TargetKey } from '@/types.ts';
import { captureIo, fixture, packageFlowTimeout } from '~/helpers.ts';

const entries = Object.entries(readLifecycles());

async function cli(argv: string[]): Promise<{ code: number; output: string }> {
  const io = captureIo(fixture('compare-app'));
  const code = await run(argv, io);
  return { code, output: io.output() };
}

async function check(target: TargetKey, format: string): ReturnType<typeof cli> {
  const result = await cli([
    'check',
    '--entry',
    'src/index.ts',
    '--target',
    target,
    '--format',
    format,
  ]);
  return result;
}

interface Report {
  summary: { errors: number; warnings: number };
  targets: { notes: string[] }[];
}

describe('the lifecycle data', () => {
  it('has an https source and a sentence for each known target', () => {
    expect(entries.length).toBeGreaterThan(0);
    for (const [key, { source, sentence, status, date }] of entries) {
      expect(targetKeys).toContain(key);
      expect(source).toMatch(/^https:\/\/\S+$/u);
      expect(sentence).not.toBe('');
      expect(['deprecated', 'ending']).toContain(status);
      expect(date ?? '2000-01-01').toMatch(/^\d{4}-\d{2}-\d{2}$/u);
    }
  });

  it('prints a date only when the entry has one', () => {
    const entry = { status: 'ending', sentence: 'It ends.', source: 'https://x.test' } as const;
    expect(lifecycleText(entry)).toBe('It ends. See https://x.test');
    expect(lifecycleText({ ...entry, date: '2027-04-09' })).toBe(
      'It ends. Date: 2027-04-09. See https://x.test',
    );
  });
});

describe('a target with a lifecycle note', () => {
  it.each(['deno-deploy', 'vercel-edge'] as const)(
    'shows it once on a check of %s, in text and in JSON',
    async target => {
      const lifecycle = readLifecycles()[target];
      const note = lifecycle === undefined ? '' : lifecycleText(lifecycle);
      const text = await check(target, 'text');
      expect(text.output.split(`note: ${note}`)).toHaveLength(2);
      const json = JSON.parse((await check(target, 'json')).output) as Report;
      expect(json.targets[0]?.notes.filter(item => item === note)).toHaveLength(1);
    },
  );

  // The counts of the same project without the note: deno has the same data and no note on a check.
  it('does not change the counts or the exit code', async () => {
    const [deploy, deno] = await Promise.all([check('deno-deploy', 'json'), check('deno', 'json')]);
    expect(deploy.code).toBe(deno.code);
    expect((JSON.parse(deploy.output) as Report).summary).toEqual(
      (JSON.parse(deno.output) as Report).summary,
    );
  });
});

describe('the other places of a lifecycle note', { timeout: packageFlowTimeout }, () => {
  it('is in the package result', async () => {
    const { output } = await cli([
      'package',
      '../packages/plain',
      '--target',
      'deno-deploy',
      '--format',
      'json',
    ]);
    const { context } = JSON.parse(output) as { context: Record<string, { notes: string[] }> };
    expect(context['deno-deploy']?.notes[0]).toContain('shutting down');
  });

  it('is in the list of targets, also for deno', async () => {
    const { output } = await cli(['targets']);
    for (const [, lifecycle] of entries) {
      expect(output).toContain(`  ${lifecycle.status}: ${lifecycleText(lifecycle)}\n`);
    }
    expect(output).not.toMatch(/netlify-edge {2}.*\n {2}(deprecated|ending):/u);
  });

  it('is not on a check of deno or netlify-edge', async () => {
    for (const target of ['deno', 'netlify-edge'] as const) {
      // eslint-disable-next-line no-await-in-loop -- one report at a time
      const { output } = await check(target, 'text');
      expect(output).not.toMatch(/shutting down|deno\.com\/blog/u);
    }
  });
});
