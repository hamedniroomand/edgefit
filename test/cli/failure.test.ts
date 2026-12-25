import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';

import { afterAll, describe, expect, it, vi } from 'vite-plus/test';

import { bugReportUrl, wantsJson, watchUncaught } from '@/cli/failure.ts';
import type { CliIo } from '@/cli/io.ts';
import { run } from '@/cli/run.ts';
import { captureIo, fixture, packageFlowTimeout } from '~/helpers.ts';
import type { CapturedIo } from '~/helpers.ts';

const scratch = mkdtempSync(path.join(tmpdir(), 'edgefit-failure-'));
const emptyReport = path.join(scratch, 'empty.json');
writeFileSync(emptyReport, '{ "version": 2, "targets": [] }');
writeFileSync(path.join(scratch, 'edgefit.config.ts'), 'export default { targets: ["nope"] };\n');
writeFileSync(path.join(scratch, 'index.js'), "import 'not-installed';\n");
symlinkSync('loop', path.join(scratch, 'loop'));
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

/** An IO whose first print throws, as a bug at the end of a command would. */
function brokenIo(cwd: string): CapturedIo {
  const io = captureIo(cwd);
  let calls = 0;
  return {
    ...io,
    stdout: (text): void => {
      calls += 1;
      if (calls === 1) {
        throw new TypeError('injected');
      }
      io.stdout(text);
    },
  };
}

/** Runs the CLI with `--format json`, and returns the exit code and the one document of stdout. */
async function failureOf(
  argv: string[],
  io = captureIo(fixture('worker')),
): Promise<{ code: number; kind: unknown; message: string; errors: string }> {
  const code = await run([...argv, '--format', 'json'], io);
  const document = JSON.parse(io.output()) as {
    version: number;
    error: { kind: string; message: string };
  };
  expect(document.version).toBe(2);
  return { code, ...document.error, errors: io.errors() };
}

describe('exit code 2 with --format json', () => {
  it.each([
    [['check', '--entry', 'missing.ts'], 'missing.ts'],
    [['check', '--root', 'missing-root'], 'missing-root is not a directory'],
    // A link to itself: the system cannot read it, which is not the same as a missing file.
    [['check', '--root', path.join(scratch, 'loop')], 'loop is not a directory'],
    [['compare', '--entry', 'missing.ts'], 'missing.ts'],
    [['diff', 'missing.json', 'missing.json'], 'Cannot read missing.json.'],
    [['package', './missing-directory'], 'missing-directory'],
    [['check', '--bogus'], "Unknown option '--bogus'"],
    [['compare', '--bogus'], "Unknown option '--bogus'"],
    [['diff', '--bogus'], "Unknown option '--bogus'"],
    [['package', '--bogus'], "Unknown option '--bogus'"],
  ])('prints the error of %j', async (argv, message) => {
    const failure = await failureOf(argv);
    expect(failure).toMatchObject({ code: 2, kind: 'input' });
    expect(failure.message).toContain(message);
    expect(failure.errors).toContain(`edgefit: ${failure.message}`);
  });

  it('prints the error of an invalid config', async () => {
    const failure = await failureOf(['check'], captureIo(scratch));
    expect(failure).toMatchObject({ code: 2, kind: 'input' });
    expect(failure.message).toContain('nope');
  });

  it('prints the hint for an import that does not resolve', async () => {
    const io = captureIo(scratch);
    const code = await run(
      ['check', '--format=json', '--config', emptyConfig(), '--entry', 'index.js'],
      io,
    );
    expect(code).toBe(2);
    expect(JSON.parse(io.output())).toMatchObject({
      version: 2,
      error: {
        kind: 'input',
        message: expect.stringContaining('not-installed') as string,
        hint: expect.stringContaining('Install the project dependencies') as string,
      },
    });
  });

  it('keeps stdout empty without --format json', async () => {
    const io = captureIo(fixture('worker'));
    expect(await run(['check', '--entry', 'json'], io)).toBe(2);
    expect(io.output()).toBe('');
  });
});

function emptyConfig(): string {
  const file = path.join(scratch, 'valid.config.mjs');
  writeFileSync(file, 'export default {};\n');
  return file;
}

describe('exit code 3', { timeout: packageFlowTimeout }, () => {
  it.each([
    [['check']],
    [['compare']],
    [['diff', emptyReport, emptyReport]],
    [['package', fixture('packages/plain')]],
  ])('reports an internal error of %j', async argv => {
    const failure = await failureOf(argv, brokenIo(fixture('worker')));
    expect(failure).toMatchObject({ code: 3, kind: 'internal', message: 'injected' });
    const [first, second] = failure.errors.split('\n');
    expect(first).toBe(`edgefit: unexpected error. Report it at ${bugReportUrl}`);
    expect(second).toBe('TypeError: injected');
    expect(failure.errors).toContain('    at ');
    const text = brokenIo(fixture('worker'));
    expect(await run(argv, text)).toBe(3);
    expect(text.output()).toBe('');
  });
});

describe('wantsJson', () => {
  it.each([
    [['check', '--format', 'json']],
    [['check', '--format=json']],
    [['check', '--format', 'xml', '--format', 'json']],
    [['check', '--format', 'json', '--format', 'xml']],
    [['check', '--bogus', '--format', 'json']],
  ])('is true for %j', argv => {
    expect(wantsJson(argv)).toBe(true);
  });

  it.each([
    [['check']],
    [['check', '--entry', 'json']],
    [['check', '--config=json']],
    [['check', '--formats', 'json']],
    [['check', 'json', '--format']],
    [['check', '--format', 'jsonx']],
    [['check', '--format', 'json', '--format', 'text']],
    [['compare', '--format=json', '--format=github']],
    [['check', '--', '--format', 'json']],
    [['deploy', '--format', 'json']],
  ])('is false for %j', argv => {
    expect(wantsJson(argv)).toBe(false);
  });
});

describe('edgefit diff of an error document', () => {
  it('names the file and shows its message', async () => {
    const io = captureIo(fixture('worker'));
    await run(['check', '--entry', 'missing.ts', '--format', 'json'], io);
    const head = path.join(scratch, 'head.json');
    writeFileSync(head, io.output());

    const failure = await failureOf(['diff', emptyReport, head]);
    expect(failure.code).toBe(2);
    expect(failure.message).toContain(`${head} is not a report`);
    expect(failure.message).toContain('missing.ts');
  });
});

/** The listener that `watchUncaught` adds, and the IO it hands to the command. */
function watched(): { io: CapturedIo; command: CliIo; throwOutside: (error: Error) => void } {
  const listeners: ((error: Error) => void)[] = [];
  vi.spyOn(process, 'on').mockImplementationOnce((_event, listener) => {
    listeners.push(listener as (error: Error) => void);
    return process;
  });
  const io = captureIo(scratch);
  const command = watchUncaught(['check', '--format', 'json'], io);
  return { io, command, throwOutside: error => listeners[0]?.(error) };
}

describe('a throw that no command catches', () => {
  it('prints the error document and exits with 3', async () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    const { io, throwOutside } = watched();
    throwOutside(new Error('late'));

    await vi.waitFor(() => {
      expect(exit).toHaveBeenCalledWith(3);
    });
    expect(JSON.parse(io.output())).toMatchObject({ error: { kind: 'internal' } });
    vi.restoreAllMocks();
  });

  it('adds no second document to a run that printed', async () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    const { io, command, throwOutside } = watched();
    command.stdout('{}\n');
    throwOutside(new Error('late'));

    await vi.waitFor(() => {
      expect(exit).toHaveBeenCalledWith(3);
    });
    expect(io.output()).toBe('{}\n');
    expect(io.errors()).toContain('unexpected error');
    vi.restoreAllMocks();
  });
});

describe('a config file of the project that cannot be used', () => {
  it.each([
    ['workerd', 'wrangler.jsonc', '{ "main": [ index'],
    ['workerd', 'wrangler.toml', 'main = = "index.js"'],
    ['deno', 'deno.json', '{ "imports": [ x'],
  ])(
    'reports a broken config of %s as a problem of the project: %s',
    async (target, file, text) => {
      const root = mkdtempSync(path.join(scratch, 'broken-'));
      writeFileSync(path.join(root, file), text);
      const failure = await failureOf(['check', '--target', target], captureIo(root));
      expect(failure).toMatchObject({ code: 2, kind: 'input' });
      expect(failure.message).toContain(`Could not parse ${path.join(root, file)}`);
    },
  );

  it('reports a config that cannot be read as a problem of the project', async () => {
    const root = mkdtempSync(path.join(scratch, 'folder-'));
    mkdirSync(path.join(root, 'wrangler.jsonc'));
    const failure = await failureOf(['check'], captureIo(root));
    expect(failure).toMatchObject({ code: 2, kind: 'input' });
    expect(failure.message).toContain(`Could not read ${path.join(root, 'wrangler.jsonc')}`);
  });
});
