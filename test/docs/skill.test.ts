import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, describe, expect, it } from 'vite-plus/test';

import { run } from '@/cli/run.ts';
import { captureIo, fixture, packageFlowTimeout } from '~/helpers.ts';

const root = path.join(import.meta.dirname, '../..');
const read = (file: string): string => readFileSync(path.join(root, file), 'utf8');

const skill = read('skills/edgefit/SKILL.md');
const page = read('docs/guide/assistants.md');

const commandsOf = (text: string): string[] => text.match(/npx edgefit [^`\n]+/gu) ?? [];
const commands = commandsOf(skill);

const scratch = mkdtempSync(path.join(tmpdir(), 'edgefit-skill-'));
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

// `package` takes a directory in place of a name, so no test needs the registry.
const values: Record<string, string> = {
  '<name>': '../packages/plain',
  '<target>': 'bun',
  'base.json': path.join(scratch, 'base.json'),
  'head.json': path.join(scratch, 'head.json'),
};

/** Runs a command as written, and writes its output to the file after `>`. */
async function runCommand(command: string): Promise<{ code: number; output: string }> {
  const words = command.split(' ').slice(2);
  const argv = words.map(word => values[word] ?? word);
  const to = argv.indexOf('>');
  const io = captureIo(fixture('compare-app'));
  const code = await run(to === -1 ? argv : argv.slice(0, to), io);
  const file = argv[to + 1];
  if (to !== -1 && file !== undefined) {
    writeFileSync(file, io.output());
  }
  return { code, output: io.output() };
}

describe('the skill', () => {
  it('has a name that is its directory, and a description', () => {
    const [, frontmatter = ''] = skill.split('---\n');
    expect(frontmatter).toMatch(/^name: edgefit$/mu);
    const description = /^description: (.+)$/mu.exec(frontmatter)?.[1] ?? '';
    expect(description.length).toBeGreaterThan(0);
    expect(description.length).toBeLessThanOrEqual(1024);
    // A colon and a space would end the plain YAML value, and the description would be lost.
    expect(description).not.toContain(': ');
  });

  it('has the same commands as the assistants page', () => {
    expect(new Set(commandsOf(page))).toEqual(new Set(commands));
    for (const name of ['package', 'check', 'diff', 'compare']) {
      expect(commands.some(command => command.startsWith(`npx edgefit ${name} `))).toBe(true);
    }
  });

  it('is at the path that the install command downloads', () => {
    const url = /raw\.githubusercontent\.com\/hamedniroomand\/edgefit\/main\/(\S+)/u.exec(page);
    expect(existsSync(path.join(root, url?.[1] ?? 'missing'))).toBe(true);
  });
});

// In the order of the skill, because `diff` reads the reports of the commands before it.
describe('each command of the skill', { timeout: packageFlowTimeout }, () => {
  it.each(commands)('runs %s and prints JSON', async command => {
    const { code, output } = await runCommand(command);
    expect([0, 1]).toContain(code);
    expect(JSON.parse(output)).toHaveProperty('version');
  });
});
