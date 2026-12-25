import process from 'node:process';
import { inspect } from 'node:util';

import { EdgefitError } from '@/errors.ts';
import { formatErrorJson } from '@/report/json.ts';
import type { ReportError } from '@/report/json.ts';

import type { CliIo } from './io.ts';

export const exitCodes = { ok: 0, findings: 1, input: 2, internal: 3 } as const;

export const bugReportUrl =
  'https://github.com/hamedniroomand/edgefit/issues/new?template=bug-report.yml';

/** The commands that have `--format json`. */
const jsonCommands: ReadonlySet<string> = new Set(['check', 'compare', 'diff', 'package']);

/**
 * Whether the arguments ask for JSON. It reads them without the parser, because the error can be
 * the one of the parser. The last `--format` wins, as in the parser. An invalid last value does not
 * hide an earlier `json`.
 */
export function wantsJson(argv: readonly string[]): boolean {
  const [command = '', ...rest] = argv;
  const end = rest.indexOf('--');
  const flags = end === -1 ? rest : rest.slice(0, end);
  const formats = flags.flatMap((flag, index) => {
    if (flag === '--format') {
      return flags.slice(index + 1, index + 2);
    }
    return flag.startsWith('--format=') ? [flag.slice('--format='.length)] : [];
  });
  const last = formats.at(-1);
  return (
    jsonCommands.has(command) && last !== 'text' && last !== 'github' && formats.includes('json')
  );
}

function describeFailure(error: unknown): { report: ReportError; log: string } {
  if (error instanceof EdgefitError) {
    const { message, hint } = error;
    const lines = hint === undefined ? message : `${message}\n${hint}`;
    return { report: { kind: 'input', message, hint }, log: `edgefit: ${lines}\n` };
  }
  const message = error instanceof Error ? error.message : String(error);
  const hint = `This is a bug in edgefit. Report it at ${bugReportUrl}`;
  return {
    report: { kind: 'internal', message, hint },
    log: `edgefit: unexpected error. Report it at ${bugReportUrl}\n${inspect(error)}\n`,
  };
}

/**
 * Prints why a command stopped, and returns its exit code. With `--format json`, stdout gets the
 * error as a document too.
 */
export function reportFailure(error: unknown, argv: readonly string[], io: CliIo): number {
  const { report, log } = describeFailure(error);
  io.stderr(log);
  if (wantsJson(argv)) {
    io.stdout(formatErrorJson(report));
  }
  return exitCodes[report.kind];
}

/**
 * Reports a throw that no command catches, such as one in a callback. Node exits with 1 for it,
 * which means findings. A run that already printed gets no second document.
 */
export function watchUncaught(argv: readonly string[], io: CliIo): CliIo {
  let printed = false;
  process.on('uncaughtException', error => {
    const code = reportFailure(error, printed ? [] : argv, io);
    // A pipe can hold output back, so wait for both streams before the exit.
    process.stdout.write('', () => {
      process.stderr.write('', () => {
        process.exit(code);
      });
    });
  });
  return {
    ...io,
    stdout: (text): void => {
      printed = true;
      io.stdout(text);
    },
  };
}
