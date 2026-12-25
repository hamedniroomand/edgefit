import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

import { run } from '@/cli/run.ts';
import { captureIo, fixture } from '~/helpers.ts';

const heading = 'This is a workspace root. These projects have a deploy config:';

async function edgefit(
  argv: string[],
  cwd: string,
): Promise<{ code: number; output: string; errors: string }> {
  const io = captureIo(cwd);
  const code = await run([...argv, '--no-color'], io);
  return { code, output: io.output(), errors: io.errors() };
}

/** The listed lines, with the padding before the file names taken out. */
function listed(errors: string): string[] {
  return errors
    .split('\n')
    .filter(line => line.startsWith('  '))
    .map(line => line.trim().replace(/ {2,}/u, ' '));
}

/** A temp folder with these files. */
function folder(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-workspace-'));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  return root;
}

const manifest = JSON.stringify({ workspaces: ['apps/*'] });
const wrangler = JSON.stringify({ main: 'index.ts', compatibility_date: '2026-04-24' });

describe('no entry at a workspace root', () => {
  it.each<[string, string[], string[]]>([
    [
      'npm',
      [],
      [
        'npx edgefit check --root apps/a (wrangler.jsonc)',
        'npx edgefit check --root apps/b (wrangler.jsonc)',
        'npx edgefit check --root "apps/with space" (edgefit.config.mjs)',
      ],
    ],
    [
      'pnpm',
      [],
      [
        'npx edgefit check --root services/api (wrangler.toml)',
        'npx edgefit check --root services/deep/worker (cloudflare.config.ts)',
      ],
    ],
    [
      'deno',
      ['--target', 'deno'],
      [
        'npx edgefit check --root apps/api --target deno (deno.json)',
        'npx edgefit check --root apps/web --target deno (deno.jsonc)',
      ],
    ],
  ])('lists the members of an %s workspace', async (name, flags, lines) => {
    const { code, errors } = await edgefit(['check', ...flags], fixture(`workspaces/${name}`));

    expect(code).toBe(2);
    expect(errors).toContain(`No entry point to scan.\n${heading}\n`);
    expect(listed(errors)).toStrictEqual(lines);
    expect(errors).not.toContain('Pass --entry');
  });
});

describe('the files that list the members', () => {
  it('reads the members from the object form of `workspaces`', async () => {
    const root = folder({
      'package.json': JSON.stringify({ workspaces: { packages: ['apps/*', '!apps/old'] } }),
      'apps/a/wrangler.json': wrangler,
      'apps/old/wrangler.json': wrangler,
    });
    const { errors } = await edgefit(['check'], root);

    expect(listed(errors)).toEqual(['npx edgefit check --root apps/a (wrangler.json)']);
  });

  it('come from the other files when one that lists members is broken', async () => {
    const root = folder({
      'package.json': manifest,
      'deno.json': '{ "workspace": [ x',
      'apps/a/wrangler.json': wrangler,
    });
    const { code, errors } = await edgefit(['check'], root);

    expect(code).toBe(2);
    expect(listed(errors)).toEqual(['npx edgefit check --root apps/a (wrangler.json)']);
  });
});

describe('the commands for the members', () => {
  it('names the targets that a member fits, and writes --root from where the user is', async () => {
    const cwd = fixture('workspaces/npm/packages');
    const flags = ['--root', '..', '--target', 'netlify-edge'];

    const { errors } = await edgefit(['check', ...flags], cwd);

    expect(listed(errors)).toStrictEqual([
      'npx edgefit check --root ../apps/site --target netlify-edge (netlify.toml)',
      'npx edgefit check --root "../apps/with space" --target netlify-edge (edgefit.config.mjs)',
    ]);
  });

  it('writes a compare command for compare', async () => {
    const { errors } = await edgefit(['compare', 'workerd'], fixture('workspaces/npm'));

    expect(listed(errors)[0]).toBe('npx edgefit compare workerd --root apps/a (wrangler.jsonc)');
  });

  it('puts the same advice in the JSON error', async () => {
    const { code, output, errors } = await edgefit(
      ['check', '--format', 'json'],
      fixture('workspaces/npm'),
    );

    const { error } = JSON.parse(output) as { error: { hint: string } };
    expect(code).toBe(2);
    expect(errors).toContain(error.hint);
    expect(error.hint).toContain('npx edgefit check --root apps/a ');
  });

  it('holds at most 10 projects', async () => {
    const members = Array.from({ length: 13 }, (_, index) => `apps/p${index + 10}/wrangler.json`);
    const root = folder({
      'package.json': manifest,
      ...Object.fromEntries(members.map(member => [member, wrangler])),
    });

    const { errors } = await edgefit(['check'], root);

    expect(listed(errors)).toHaveLength(11);
    expect(listed(errors).at(-1)).toBe('and 3 more projects');
  });
});

describe('a root that keeps the message of today', () => {
  it.each<[string, () => string]>([
    ['is one without a deploy config in a member', (): string => fixture('workspaces/plain')],
    [
      'is one with a wrangler config of its own',
      (): string =>
        folder({
          'package.json': manifest,
          'wrangler.json': '{}',
          'apps/a/wrangler.json': wrangler,
        }),
    ],
  ])('%s', async (_name, root) => {
    const { code, errors } = await edgefit(['check'], root());

    expect(code).toBe(2);
    expect(errors).toContain('Pass --entry, or set `entry` in edgefit.config.ts.');
    expect(errors).not.toContain(heading);
  });
});

describe('--entry into a member with its own config', () => {
  const note = 'apps/a has its own wrangler.jsonc, which this run does not read.';

  it('gets a note that names --root', async () => {
    const { code, output } = await edgefit(
      ['check', '--entry', 'apps/a/src/index.ts'],
      fixture('workspaces/npm'),
    );

    expect(code).toBe(0);
    expect(output).toContain(`note: ${note}`);
    expect(output).toContain('run `npx edgefit check --root apps/a`.');
  });

  it.each<[string, Record<string, string>]>([
    ['the root has a wrangler config', { 'wrangler.json': wrangler }],
    [
      'the edgefit config sets what the member config would',
      {
        'edgefit.config.mjs': "export default { workerd: { compatibilityDate: '2026-04-24' } };",
      },
    ],
  ])('gets no note when %s', async (_name, files) => {
    const root = folder({
      'package.json': manifest,
      'apps/a/wrangler.jsonc': wrangler,
      'apps/a/index.ts': 'export default {};',
      ...files,
    });

    const { code, output } = await edgefit(['check', '--entry', 'apps/a/index.ts'], root);

    expect(code).toBe(0);
    expect(output).not.toContain('has its own');
  });

  it('is checked as before when a file that names the members is broken', async () => {
    const files = { 'package.json': manifest, 'deno.json': '{ "workspace": [ x' };
    const root = folder({
      ...files,
      'apps/a/wrangler.json': wrangler,
      'apps/a/index.ts': 'export default {};',
    });
    const { code, errors } = await edgefit(['check', '--entry', 'apps/a/index.ts'], root);

    expect(errors).toBe('');
    expect(code).toBe(0);
  });
});
