import { existsSync, globSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import { parseYAML } from 'confbox';

import { findDenoConfig, readJsonc } from '@/targets/deno/deno-config.ts';
import { readPackageJson } from '@/targets/entry-sources.ts';

/** What holds no project of its own: dependencies, build output and dot folders. */
const skipped = /(?:^|\/)(?:node_modules|dist|build|\.(?!\.?(?:\/|$))[^/]*)(?:\/|$)/u;

/** The list of a `workspaces` or `workspace` field: an array, or an object that holds it at `key`. */
function patternList(value: unknown, key: string): string[] {
  const list =
    typeof value === 'object' && value !== null && key in value
      ? (value as Record<string, unknown>)[key]
      : value;
  return Array.isArray(list) ? list.filter(item => typeof item === 'string') : [];
}

function pnpmPatterns(root: string): string[] {
  const file = path.join(root, 'pnpm-workspace.yaml');
  if (!existsSync(file)) {
    return [];
  }
  try {
    return patternList(parseYAML(readFileSync(file, 'utf8')), 'packages');
  } catch {
    return [];
  }
}

function denoPatterns(root: string): string[] {
  const file = findDenoConfig(root);
  try {
    return file === undefined ? [] : patternList(readJsonc(file).workspace, 'members');
  } catch {
    return [];
  }
}

/** The members only help with advice, so a file that cannot be read adds none and stops nothing. */
function workspacePatterns(root: string): string[] {
  return [
    ...patternList(readPackageJson(root)?.workspaces, 'packages'),
    ...pnpmPatterns(root),
    ...denoPatterns(root),
  ];
}

function directoriesOf(root: string, pattern: string): string[] {
  const matches = globSync(pattern.replace(/\/+$/u, ''), {
    cwd: root,
    exclude: name => path.basename(name) === 'node_modules',
  });
  return matches
    .filter(
      match =>
        statSync(path.resolve(root, match), { throwIfNoEntry: false })?.isDirectory() === true,
    )
    .map(match => path.relative(root, path.resolve(root, match)).split(path.sep).join('/'));
}

/**
 * The directories of the workspace members that `package.json`, `pnpm-workspace.yaml` and the Deno
 * config name, as sorted paths from the root. A pattern that starts with `!` takes matches out.
 */
export function memberDirectories(root: string): string[] {
  const patterns = workspacePatterns(root);
  const excluded = new Set(
    patterns
      .filter(pattern => pattern.startsWith('!'))
      .flatMap(pattern => directoriesOf(root, pattern.slice(1))),
  );
  const found = patterns
    .filter(pattern => !pattern.startsWith('!'))
    .flatMap(pattern => directoriesOf(root, pattern));
  return [...new Set(found)]
    .filter(member => member !== '' && !excluded.has(member) && !skipped.test(member))
    .toSorted();
}
