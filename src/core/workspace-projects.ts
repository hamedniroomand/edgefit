import path from 'node:path';

import { deployConfig, edgefitConfig } from '@/targets/deploy-config.ts';
import { isWorkspaceRoot } from '@/targets/entry-sources.ts';
import { memberDirectories } from '@/targets/workspace-members.ts';
import type { TargetKey } from '@/types.ts';

/** A workspace member with a config that fits a target of the run. */
export interface WorkspaceProject {
  /** From the root of the workspace. */
  directory: string;
  /** The configs that make it count. */
  files: string[];
  /** The targets of the run that it fits. An edgefit config can set any of them. */
  targets: TargetKey[];
  hasEdgefitConfig: boolean;
}

function projectAt(
  root: string,
  directory: string,
  targets: readonly TargetKey[],
): WorkspaceProject | undefined {
  const absolute = path.resolve(root, directory);
  const deploy = targets.flatMap(target => {
    const file = deployConfig(absolute, target);
    return file === undefined ? [] : [{ target, file }];
  });
  const own = edgefitConfig(absolute);
  if (deploy.length === 0 && own === undefined) {
    return undefined;
  }
  const files = deploy.length > 0 ? deploy.map(item => item.file) : [own ?? ''];
  return {
    directory,
    files: [...new Set(files)],
    targets: own === undefined ? deploy.map(item => item.target) : [...targets],
    hasEdgefitConfig: own !== undefined,
  };
}

/** The members of a workspace root that have a config for one of the targets. None elsewhere. */
export function workspaceProjects(root: string, targets: readonly TargetKey[]): WorkspaceProject[] {
  if (!isWorkspaceRoot(root)) {
    return [];
  }
  return memberDirectories(root).flatMap(directory => projectAt(root, directory, targets) ?? []);
}

/**
 * Whether the root has a platform config of its own for a target. The `deno.json` of a Deno
 * workspace is the file that lists the members, so it does not count.
 */
export function hasOwnDeployConfig(root: string, targets: readonly TargetKey[]): boolean {
  return targets.some(
    target => !target.startsWith('deno') && deployConfig(root, target) !== undefined,
  );
}
