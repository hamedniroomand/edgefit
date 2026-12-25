import manifest from '@pkg' with { type: 'json' };

import { EdgefitError } from '@/errors.ts';

import { runCheck } from './commands/check.ts';
import { runCompare } from './commands/compare.ts';
import { runDiff } from './commands/diff.ts';
import { runPackage } from './commands/package.ts';
import { runTargets } from './commands/targets.ts';
import { exitCodes, reportFailure } from './failure.ts';
import { helpText } from './help.ts';
import type { CliIo } from './io.ts';

function dispatch(argv: string[], io: CliIo): Promise<number> | number {
  const [command, ...rest] = argv;
  switch (command) {
    case 'check': {
      return runCheck(rest, io);
    }
    case 'compare': {
      return runCompare(rest, io);
    }
    case 'diff': {
      return runDiff(rest, io);
    }
    case 'package': {
      return runPackage(rest, io);
    }
    case 'targets': {
      return runTargets(io);
    }
    case '--version':
    case '-v': {
      io.stdout(`${manifest.version}\n`);
      return exitCodes.ok;
    }
    case undefined:
    case 'help':
    case '--help':
    case '-h': {
      io.stdout(helpText);
      return exitCodes.ok;
    }
    default: {
      throw new EdgefitError(`Unknown command: ${command}`, 'Run `edgefit help` for usage.');
    }
  }
}

/** Runs the CLI and returns its exit code. An error of the input is reported without a stack trace. */
export async function run(argv: string[], io: CliIo): Promise<number> {
  try {
    return await dispatch(argv, io);
  } catch (error) {
    return reportFailure(error, argv, io);
  }
}
