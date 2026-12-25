import { parseCheckArgs } from '@/cli/args.ts';
import type { CliIo } from '@/cli/io.ts';
import { loadProject } from '@/cli/project.ts';
import { checkFromCli } from '@/cli/workspace-advice.ts';
import { exitCodeOf } from '@/core/check.ts';
import { formatReport } from '@/report/index.ts';

export async function runCheck(argv: string[], io: CliIo): Promise<number> {
  const args = parseCheckArgs(argv);
  const { root, config, partialConfig } = await loadProject(args, io);
  const result = await checkFromCli('check', args, io, {
    root,
    config,
    built: args.built,
    partialConfig,
  });
  io.stdout(
    formatReport(result, args.format, { color: args.color && io.color, verbose: args.verbose }),
  );
  return exitCodeOf(result);
}
