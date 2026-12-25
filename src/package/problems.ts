import { formatLocation } from '@/report/summary.ts';
import type { Paint } from '@/report/text.ts';
import type { TargetKey } from '@/types.ts';

import type { EntryFinding, EntryStatus, PackageResult } from './result.ts';

/** The findings of each target that the text report lists without `--verbose`. */
const shownPerTarget = 5;

export interface ProblemOptions {
  paint: Paint;
  /** List every finding, with its file and its import chain. */
  verbose: boolean;
}

interface Row {
  subpath: string;
  cell: EntryStatus;
}

interface Shared {
  finding: EntryFinding;
  subpaths: Set<string>;
  /** The different places of the finding, which the first line of a target counts one by one. */
  places: Set<string>;
}

/** What makes two findings the same line. The place counts only where it is printed. */
function keyOf({ level, category, api, detail, location }: EntryFinding, place: boolean): string {
  return JSON.stringify([level, category, api, detail, place ? location : undefined]);
}

/** Each finding of the rows once, with the subpaths that have it. Errors come first. */
function sharedFindings(rows: readonly Row[], place: boolean): Shared[] {
  const found = new Map<string, Shared>();
  for (const { subpath, cell } of rows) {
    for (const finding of cell.findings ?? []) {
      const key = keyOf(finding, place);
      const shared = found.get(key) ?? { finding, subpaths: new Set(), places: new Set() };
      shared.subpaths.add(subpath);
      shared.places.add(JSON.stringify(finding.location));
      found.set(key, shared);
    }
  }
  return [...found.values()].toSorted(
    (a, b) => Number(b.finding.level === 'error') - Number(a.finding.level === 'error'),
  );
}

/** The errors and warnings of the rows, where one that several subpaths share counts once. */
function countsOf(rows: readonly Row[]): string {
  const [only, ...others] = rows;
  const places = sharedFindings(rows, true);
  const count = (level: EntryFinding['level'], word: string): string => {
    const own = level === 'error' ? only?.cell.errors : only?.cell.warnings;
    const total =
      others.length === 0 ? (own ?? 0) : places.filter(item => item.finding.level === level).length;
    return `${total} ${word}${total === 1 ? '' : 's'}`;
  };
  return `${count('error', 'error')}, ${count('warning', 'warning')}`;
}

function findingLines(
  { finding, subpaths, places }: Shared,
  total: number,
  { paint, verbose }: ProblemOptions,
): string[] {
  const { category, api, detail, suggestion, location, chain = [] } = finding;
  const lines = [`    ${paint('bold', category)}  ${api}  ${detail}`];
  if (suggestion !== undefined) {
    lines.push(`      ${paint('green', `fix: ${suggestion.text}`)}`);
  }
  if (places.size > 1) {
    lines.push(paint('dim', `      in ${places.size} places`));
  }
  if (subpaths.size < total) {
    lines.push(paint('dim', `      only in ${[...subpaths].join(', ')}`));
  }
  if (verbose && location !== undefined) {
    lines.push(paint('dim', `      ${formatLocation(location)}`));
  }
  if (verbose && chain.length > 1) {
    lines.push(paint('dim', `      via ${chain.join(' > ')}`));
  }
  return lines;
}

/** The subpaths of a target that fail or warn, with why. */
function failingLines(key: TargetKey, rows: readonly Row[], options: ProblemOptions): string[] {
  if (rows.length === 0) {
    return [];
  }
  const found = sharedFindings(rows, options.verbose);
  const shown = options.verbose ? found : found.slice(0, shownPerTarget);
  const hidden = found.length - shown.length;
  return [
    `  ${rows.map(row => row.subpath).join(', ')} on ${key}: ${countsOf(rows)}`,
    ...shown.flatMap(item => findingLines(item, rows.length, options)),
    ...(hidden > 0 ? [options.paint('dim', `    and ${hidden} more, use --verbose`)] : []),
  ];
}

/** The subpaths of a target that have no result, one line for each reason. */
function uncheckedLines(key: TargetKey, rows: readonly Row[]): string[] {
  const reasons = new Map<string, string[]>();
  for (const { subpath, cell } of rows) {
    const reason =
      cell.status === 'error'
        ? `could not be checked: ${cell.message ?? 'unknown error'}`
        : `not checked: ${cell.message ?? 'unknown reason'}`;
    reasons.set(reason, [...(reasons.get(reason) ?? []), subpath]);
  }
  return [...reasons].map(([reason, subpaths]) => `  ${subpaths.join(', ')} on ${key}: ${reason}`);
}

/** Why each target does not pass. */
export function problemLines(result: PackageResult, options: ProblemOptions): string[] {
  const lines = result.targets.flatMap(key => {
    const rows = result.entries.flatMap(entry => {
      const cell = entry.results[key];
      return cell === undefined ? [] : [{ subpath: entry.subpath, cell }];
    });
    const failing = rows.filter(row => row.cell.status === 'fail' || row.cell.status === 'warn');
    const unchecked = rows.filter(
      row => row.cell.status === 'error' || row.cell.status === 'unchecked',
    );
    return [...failingLines(key, failing, options), ...uncheckedLines(key, unchecked)];
  });
  return lines.length === 0 ? [] : ['', ...lines];
}
