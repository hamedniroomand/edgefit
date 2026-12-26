import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

import { run } from '@/cli/run.ts';
import { check } from '@/core/check.ts';
import { createVercelEdgeTarget } from '@/targets/vercel/index.ts';
import { captureIo, edgefitError } from '~/helpers.ts';

const server = `import { createServer } from 'node:http';
export default () => { createServer(); return new Response('x'); };
`;
const config = { targets: ['vercel-edge' as const] };

function project(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-middleware-'));
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
  return root;
}

const entriesOf = (files: Record<string, string>): string[] =>
  createVercelEdgeTarget(project(files)).entries.exact?.files ?? [];
const next = (range: string): string => JSON.stringify({ dependencies: { next: range } });
const vercelProject = (created: string): Record<string, string> => ({
  '.vercel/project.json': JSON.stringify({ settings: { createdAt: Date.parse(created) } }),
});

describe('middleware of a project without Next.js', () => {
  it('is not checked when it sets no runtime, and the error says why and what to do', async () => {
    const root = project({ 'middleware.js': server });
    const error = await edgefitError(check({ root, config }));
    expect(error.message).toBe('No entry point to scan.');
    expect(error.hint).toContain('middleware.js sets no runtime');
    expect(error.hint).toContain('created before 2026-09-01 may still run it');
    expect(error.hint).toContain('Pass `--entry middleware.js`');
    const io = captureIo(root);
    expect(await run(['check', '--target', 'vercel-edge', '--no-color'], io)).toBe(2);
  });

  it('is checked when it is given with --entry', async () => {
    const root = project({ 'middleware.js': server });
    const result = await check({ root, config: { ...config, entry: 'middleware.js' } });
    expect(result.reports[0]?.findings.map(finding => finding.api)).toEqual([
      'node:http.createServer',
    ]);
  });

  it('leaves the other entries as they are, with a note', async () => {
    const root = project({
      'middleware.ts': server,
      'api/edge.ts': "export const config = { runtime: 'edge' };\nexport default () => 1;\n",
    });
    const [report] = (await check({ root, config })).reports;
    expect(report?.entries).toEqual(['api/edge.ts']);
    expect(report?.findings).toEqual([]);
    expect(report?.target.notes.join('\n')).toContain(
      'does not take middleware.ts as an entry by itself',
    );
  });
});

describe('middleware without Next.js that sets a runtime', () => {
  it.each([
    "export const config = { runtime: 'edge' };",
    "export const config = { runtime: 'experimental-edge' };",
    "export const config = { runtime: 'edge' } satisfies { runtime: string };",
    "export const config = { runtime: 'edge' } as const;",
    "export const config = { matcher: '/x' };\nexport const runtime = 'edge';",
  ])('is checked with %s', setting => {
    expect(entriesOf({ 'middleware.ts': `${setting}\n${server}` })).toEqual(['middleware.ts']);
  });

  it('is skipped with runtime nodejs, also in a project from before the new default', () => {
    const files = {
      'middleware.ts': `export const config = { runtime: 'nodejs' };\n${server}`,
      ...vercelProject('2025-01-01'),
    };
    expect(entriesOf(files)).toEqual([]);
  });

  it('does not count export const runtime, which only Next.js reads', () => {
    const files = {
      'middleware.ts': `export const runtime = 'nodejs';\n${server}`,
      ...vercelProject('2025-01-01'),
    };
    expect(entriesOf(files)).toEqual(['middleware.ts']);
  });
});

describe('a middleware or a manifest with a mistake', () => {
  it('says that Vercel does not accept the runtime', () => {
    const source = `export const config = { runtime: 'node' };\n${server}`;
    const target = createVercelEdgeTarget(project({ 'middleware.ts': source }));
    expect(target.entries.exact).toBeUndefined();
    expect(target.info.notes.join('\n')).toContain(
      "sets runtime 'node', which Vercel does not accept",
    );
  });

  it.each(['{"dependencies":"next"}', '{"devDependencies":3}', '{"dependencies":null}'])(
    'does not stop on package.json %s',
    manifest => {
      expect(entriesOf({ 'package.json': manifest, 'middleware.ts': server })).toEqual([]);
    },
  );
});

describe('the date of the Vercel project', () => {
  it('keeps the middleware of a project from before 2026-09-01', () => {
    const files = { 'middleware.js': server, ...vercelProject('2026-08-31') };
    expect(entriesOf(files)).toEqual(['middleware.js']);
  });

  it('skips it for a newer project, without the warning about older ones', () => {
    const root = project({ 'middleware.js': server, ...vercelProject('2026-09-02') });
    const target = createVercelEdgeTarget(root);
    expect(target.entries.exact).toBeUndefined();
    expect(target.info.notes.join('\n')).not.toContain('created before');
  });
});

describe('middleware of a Next.js project', () => {
  it.each(['^15', '15.5.31', '16.5.3'])('is checked by default with next %s', range => {
    const files = { 'package.json': next(range), 'middleware.ts': server };
    expect(entriesOf({ ...files, ...vercelProject('2026-10-01') })).toEqual(['middleware.ts']);
  });

  it('is skipped with export const runtime nodejs', () => {
    const source = `export const runtime = 'nodejs';\n${server}`;
    expect(entriesOf({ 'package.json': next('^16'), 'middleware.ts': source })).toEqual([]);
  });

  it.each<Record<string, string>>([
    { 'next.config.mjs': 'export default {};\n', 'middleware.ts': server },
    { 'middleware.ts': `import { NextResponse } from 'next/server';\n${server}` },
    { 'package.json': '{"devDependencies":{"next":"16"}}', 'middleware.ts': server },
  ])('is known without a next dependency: %o', files => {
    expect(entriesOf(files)).toEqual(['middleware.ts']);
  });
});
