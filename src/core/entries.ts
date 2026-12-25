import path from 'node:path';
import process from 'node:process';

import { EdgefitError } from '@/errors.ts';
import { globFiles } from '@/targets/glob-files.ts';
import type { Target } from '@/targets/index.ts';
import type { EdgefitConfig } from '@/types.ts';

import { WorkspaceEntryError } from './workspace-advice.ts';
import { hasOwnDeployConfig, workspaceProjects } from './workspace-projects.ts';

const globCharacters = /[*?[\]{}]/u;

function matchPattern(root: string, pattern: string): string[] {
  const matches = globFiles(root, pattern);
  if (matches.length === 0) {
    throw new EdgefitError(
      `No file matches the entry pattern ${pattern}.`,
      'Check the pattern, which is relative to the project root.',
    );
  }
  return matches;
}

/**
 * Turns entries and glob patterns into a sorted list of files relative to the root, without
 * duplicates. A plain path is kept even when the file is missing, so the build reports it.
 */
export function expandEntries(root: string, patterns: readonly string[]): string[] {
  const files = patterns.flatMap(pattern =>
    globCharacters.test(pattern) ? matchPattern(root, pattern) : [pattern],
  );
  const relative = files.map(file => path.relative(root, path.resolve(root, file)));
  return [...new Set(relative)].sort();
}

const shownEntries = 3;

/** `entry a.ts`, `entries a.ts, b.ts, c.ts +2 more` when there are more than a few, or `no server code` for none. */
export function describeEntries(entries: readonly string[]): string {
  if (entries.length === 0) {
    return 'no server code';
  }
  if (entries.length === 1) {
    return `entry ${entries[0]}`;
  }
  const rest = entries.length - shownEntries;
  const more = rest > 0 ? ` +${rest} more` : '';
  return `entries ${entries.slice(0, shownEntries).join(', ')}${more}`;
}

export interface TargetEntries {
  /** Empty when the target has nothing to run: the check gives an empty result with the note in `notes`. */
  entries: string[];
  /** Where the entries came from, as shown in the settings line. */
  source: string;
  /** Notes for the report: that the entries were guessed, or that build output is out of date. */
  notes: string[];
  /** The entries are build output. */
  built: boolean;
}

const explicitSource = '--entry or the config';

function explain(target: Target): string[] {
  const { searched } = target.entries;
  return searched.length === 0 ? [] : [`  ${target.info.key}: ${searched.join(', ')}`];
}

/**
 * The entries of one target, from its own exact match, then its static output, then the exact
 * match of the `lender`, then its own guess. A target with static output has no entry on purpose,
 * so its list stays empty: the graph is empty, and the report holds the note and no finding.
 */
function detected(target: Target, lender: Target | undefined): TargetEntries | undefined {
  const { exact, guess, shared, staticOutput } = target.entries;
  if (exact !== undefined) {
    return { entries: exact.files, source: exact.source, notes: exact.notes, built: exact.built };
  }
  const nothing = staticOutput?.();
  if (nothing !== undefined) {
    return { entries: [], source: nothing.source, notes: [nothing.note], built: false };
  }
  if (shared && lender?.entries.exact !== undefined) {
    const { files, source, notes, built } = lender.entries.exact;
    return { entries: files, source: `${lender.info.key}: ${source}`, notes, built };
  }
  return guess === undefined
    ? undefined
    : {
        entries: guess.files,
        source: guess.source,
        notes: [
          ...guess.notes,
          `The entries were guessed from ${guess.source}. Pass --entry if they are wrong.`,
        ],
        built: guess.built,
      };
}

/** Why no target has an entry, and where each one looked. */
function noEntry(root: string, targets: readonly Target[]): EdgefitError {
  const keys = targets.map(target => target.info.key);
  const projects = hasOwnDeployConfig(root, keys) ? [] : workspaceProjects(root, keys);
  if (projects.length > 0) {
    return new WorkspaceEntryError({ root, cwd: process.cwd(), command: 'check' }, projects);
  }
  const searched = targets.flatMap(target => explain(target));
  const advice = targets.flatMap(target => target.entries.advice?.() ?? []);
  const generic = targets.every(target => target.entries.advice !== undefined)
    ? []
    : ['Pass --entry, or set `entry` in edgefit.config.ts.'];
  return new EdgefitError(
    'No entry point to scan.',
    [...(searched.length > 0 ? ['Searched:', ...searched] : []), ...advice, ...generic].join('\n'),
  );
}

/**
 * An entry from the CLI or the config applies to every target. Without one, a target uses, in
 * order: its own exact match, its static output, the exact match of the first other shared target
 * that has one, and its own guess. A guess is never lent to another target. A target left without
 * entries gets `undefined` and is skipped, unless no target has any: then the run fails and the
 * error lists where each target looked.
 */
export function entriesFor(
  root: string,
  targets: readonly Target[],
  config: EdgefitConfig,
): (TargetEntries | undefined)[] {
  const configured = [config.entry ?? []].flat();
  if (configured.length > 0) {
    const entries = expandEntries(root, configured);
    return targets.map(() => ({ entries, source: explicitSource, notes: [], built: false }));
  }
  const lender = targets.find(
    target => target.entries.shared && target.entries.exact !== undefined,
  );
  const found = targets.map(target => detected(target, lender));
  if (found.every(item => item === undefined)) {
    throw noEntry(root, targets);
  }
  return found;
}
