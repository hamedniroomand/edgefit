import path from 'node:path';

import { EdgefitError } from '@/errors.ts';
import type { TargetKey } from '@/types.ts';

import type { WorkspaceProject } from './workspace-projects.ts';

/** How the user ran edgefit, so a command for a member is right where they are. */
export interface Invocation {
  root: string;
  cwd: string;
  command: 'check' | 'compare';
  /** The targets of the command line. */
  targets?: readonly TargetKey[] | undefined;
}

const listedProjects = 10;

/** As one word of a shell command. Double quotes also work in the Windows shells. */
function shellWord(value: string): string {
  if (/^[\w./@:+,-]+$/u.test(value)) {
    return value;
  }
  return /["$`\\!]/u.test(value) ? `'${value.replaceAll("'", `'\\''`)}'` : `"${value}"`;
}

/**
 * The targets to name for a member. Without them, `check` takes the targets of the member's
 * edgefit config, else workerd, and `compare` takes its own set.
 */
function namedTargets(invocation: Invocation, project: WorkspaceProject): readonly TargetKey[] {
  if (invocation.targets !== undefined) {
    return project.targets;
  }
  const isDefault = project.targets.join(',') === 'workerd';
  return invocation.command === 'compare' || project.hasEdgefitConfig || isDefault
    ? []
    : project.targets;
}

/** The command that checks one member from where the user is. */
export function runCommand(invocation: Invocation, project: WorkspaceProject): string {
  const { command } = invocation;
  const member = path.resolve(invocation.root, project.directory);
  const relative = path.relative(invocation.cwd, member).split(path.sep).join('/') || '.';
  const targets = namedTargets(invocation, project);
  const words = [
    'npx edgefit',
    command,
    ...(command === 'compare' ? targets : []),
    '--root',
    shellWord(relative.startsWith('-') ? `./${relative}` : relative),
    ...(command === 'compare' ? [] : targets.flatMap(target => ['--target', target])),
  ];
  return words.join(' ');
}

function projectLines(invocation: Invocation, projects: readonly WorkspaceProject[]): string[] {
  const shown = projects.slice(0, listedProjects).map(project => ({
    command: runCommand(invocation, project),
    files: project.files.join(', '),
  }));
  const width = Math.max(...shown.map(item => item.command.length));
  const rest = projects.length - shown.length;
  return [
    ...shown.map(({ command, files }) => `  ${command.padEnd(width)}   (${files})`),
    ...(rest > 0 ? [`  and ${rest} more project${rest === 1 ? '' : 's'}`] : []),
  ];
}

/** No entry at a workspace root whose members have deploy configs: the fix is to check one of them. */
export class WorkspaceEntryError extends EdgefitError {
  public readonly projects: readonly WorkspaceProject[];

  public constructor(invocation: Invocation, projects: readonly WorkspaceProject[]) {
    const hint = [
      'This is a workspace root. These projects have a deploy config:',
      ...projectLines(invocation, projects),
    ];
    super('No entry point to scan.', hint.join('\n'));
    this.projects = projects;
  }
}
