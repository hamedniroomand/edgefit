import path from 'node:path';

import type { CliIo } from '@/cli/io.ts';
import { check } from '@/core/check.ts';
import type { CheckOptions, CheckResult, TargetReport } from '@/core/check.ts';
import { runCommand, WorkspaceEntryError } from '@/core/workspace-advice.ts';
import type { Invocation } from '@/core/workspace-advice.ts';
import { hasOwnDeployConfig, workspaceProjects } from '@/core/workspace-projects.ts';
import type { WorkspaceProject } from '@/core/workspace-projects.ts';
import { EdgefitError } from '@/errors.ts';
import { deployConfig, edgefitConfig } from '@/targets/deploy-config.ts';
import type { EdgefitConfig, TargetKey } from '@/types.ts';

/** Whether the edgefit config says what the platform config of the target would say. */
function configures(config: EdgefitConfig, target: TargetKey): boolean {
  const { workerd, netlify, deno } = config;
  if (target === 'workerd') {
    return workerd?.wranglerConfig !== undefined || workerd?.compatibilityDate !== undefined;
  }
  if (target === 'netlify-edge') {
    return netlify?.configFile !== undefined;
  }
  return target.startsWith('deno') && deno?.configFile !== undefined;
}

/** Whether the run of a target at the root leaves out the config that a member has for it. */
function isLeftOut(
  invocation: Invocation,
  config: EdgefitConfig,
  project: WorkspaceProject,
  target: TargetKey,
): boolean {
  const { root } = invocation;
  // A member with only an edgefit config is no better off than a root that has one.
  const onlyEdgefit =
    deployConfig(path.resolve(root, project.directory), target) === undefined &&
    edgefitConfig(root) !== undefined;
  return (
    project.targets.includes(target) &&
    !onlyEdgefit &&
    !hasOwnDeployConfig(root, [target]) &&
    !configures(config, target)
  );
}

/** The deepest member that holds an entry. */
function memberOf(
  projects: readonly WorkspaceProject[],
  entry: string,
): WorkspaceProject | undefined {
  return projects
    .filter(project => entry.startsWith(`${project.directory}/`))
    .toSorted((left, right) => right.directory.length - left.directory.length)[0];
}

function memberNotes(
  invocation: Invocation,
  config: EdgefitConfig,
  report: TargetReport,
  projects: readonly WorkspaceProject[],
): string[] {
  const { key } = report.target;
  const members = report.entries.flatMap(entry => memberOf(projects, entry) ?? []);
  return [...new Set(members)]
    .filter(project => isLeftOut(invocation, config, project, key))
    .map(
      project =>
        `${project.directory} has its own ${project.files.join(', ')}, which this run does not read. To check that project, run \`${runCommand(invocation, project)}\`.`,
    );
}

/** The members for the notes. The check is done without them, so a broken file that names members does not stop it. */
function projectsForNotes(root: string, targets: readonly TargetKey[]): WorkspaceProject[] {
  try {
    return workspaceProjects(root, targets);
  } catch (error) {
    if (error instanceof EdgefitError) {
      return [];
    }
    throw error;
  }
}

/** Adds a note to each report whose `--entry` points into a member that has its own config. */
function noteMemberEntries(
  result: CheckResult,
  config: EdgefitConfig,
  invocation: Invocation,
): void {
  const keys = result.reports.map(report => report.target.key);
  const projects = projectsForNotes(invocation.root, keys);
  for (const report of result.reports) {
    const notes = [...report.target.notes, ...memberNotes(invocation, config, report, projects)];
    report.target = { ...report.target, notes };
  }
}

/** The flags that a command for a member keeps, and whether `--entry` was passed. */
interface CliArgs {
  targets: TargetKey[] | undefined;
  entry: string[] | undefined;
}

/** `check`, with the advice about workspace members for the command that the user ran. */
export async function checkFromCli(
  command: Invocation['command'],
  args: CliArgs,
  io: CliIo,
  options: CheckOptions & { root: string; config: EdgefitConfig },
): Promise<CheckResult> {
  const { root, config } = options;
  const { targets, entry } = args;
  const invocation: Invocation = { root, cwd: io.cwd, command, targets };
  let result: CheckResult;
  try {
    result = await check(options);
  } catch (error) {
    // The same error, with commands that are right where the user is, and with their flags.
    throw error instanceof WorkspaceEntryError
      ? new WorkspaceEntryError(invocation, error.projects)
      : error;
  }
  if (entry !== undefined) {
    noteMemberEntries(result, config, invocation);
  }
  return result;
}
