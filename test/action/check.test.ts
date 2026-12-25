import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

import { runScript, temporaryDirectory, write } from './scripts.ts';

/** The arguments `check.sh` gives to edgefit, as a stand-in for the CLI writes them. */
function argumentsFor(environment: string): { args: string[]; root: string } {
  const root = temporaryDirectory();
  const cli = path.join(root, 'cli.cjs');
  write(cli, 'process.stdout.write(JSON.stringify(process.argv.slice(2)));');
  const report = path.join(root, 'report.json');
  const run = runScript(
    'check.sh',
    root,
    {
      EDGEFIT: cli,
      TARGETS: '',
      ENTRY: '',
      ENVIRONMENT: environment,
      WORKING_DIRECTORY: '.',
      INSTALL_COMMAND: '',
    },
    [root, report],
  );
  expect(run.status).toBe(0);
  return { args: JSON.parse(readFileSync(report, 'utf8')) as string[], root };
}

const plain = ['check', '--format', 'json', '--root', '.'];

describe('the environment input', () => {
  it('passes no flag when it is empty', () => {
    expect(argumentsFor('').args).toEqual(plain);
  });

  it('passes the name as `--env`', () => {
    expect(argumentsFor('production').args).toEqual([...plain, '--env=production']);
  });

  it.each(['a; touch pwned', '$(touch pwned)', '`touch pwned`', '--entry x *'])(
    'passes %s as one argument, without running it',
    name => {
      const { args, root } = argumentsFor(name);
      expect(args).toEqual([...plain, `--env=${name}`]);
      expect(existsSync(path.join(root, 'pwned'))).toBe(false);
    },
  );
});
