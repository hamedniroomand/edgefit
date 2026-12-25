import path from 'node:path';
import process from 'node:process';

import { builtEntries, isBuildOutput } from '@/built/entry.ts';
import { missingPeersOf, resolveGraph } from '@/resolve/graph.ts';
import { createTargets, globalScopeOf, loadOnlyGlobals } from '@/targets/index.ts';
import type { Target, TargetInfo } from '@/targets/index.ts';
import type { EdgefitConfig, Finding, IgnoreRule, TargetKey } from '@/types.ts';

import { entriesFor } from './entries.ts';
import type { TargetEntries } from './entries.ts';
import {
  collectFindings,
  collectSupported,
  defaultLevels,
  loadSuggestions,
  loadUnreached,
  ruleResults,
  unreachedOptionPaths,
} from './findings.ts';
import type { FindingOptions, IgnoreRuleUse, RuleMatches, SupportedApi } from './findings.ts';
import { shownModules, settleTargets } from './run-targets.ts';
import type { FailedTarget } from './run-targets.ts';
import { scanModules, toPosix } from './scan.ts';
import type { SuppliedLoad } from './scan.ts';

export type { FailedTarget } from './run-targets.ts';

export interface CheckOptions {
  /** Project root. Defaults to the current working directory. */
  root?: string;
  config?: EdgefitConfig;
  /**
   * Scan this build output instead of the source: its entry file, or the directory holding it.
   * Relative to the root.
   */
  built?: string;
  /** Also list the reached APIs each target supports, as `TargetReport.supported`. */
  includeSupported?: boolean;
  /** List an optional peer dependency that is not installed as `TargetReport.missingPeers`, not as a finding. */
  missingPeersAsNotes?: boolean;
  /** Name the exports of the package that the entry imports on a finding that only some of them reach, as `Finding.exports`. */
  byExport?: boolean;
  /** The run leaves out a part of the config, so no `ignore` rule is reported as unused. */
  partialConfig?: boolean;
}

export interface TargetReport {
  target: TargetInfo;
  entries: string[];
  modules: number;
  findings: Finding[];
  /** Findings in code that only runs when the API exists, kept out of `findings`. */
  guarded: Finding[];
  ignored: number;
  /** Empty unless `includeSupported` is set. */
  supported: SupportedApi[];
  /** The optional peer dependencies that are not installed, and that the code reaches. Only with `missingPeersAsNotes`. */
  missingPeers?: string[];
  /** Where the code loads a module that its user names. These are not findings. */
  suppliedLoads?: SuppliedLoad[];
}

/** A target left out of the run because it has no entry. */
export interface SkippedTarget {
  key: TargetKey;
  /** What the target looked at, so the user can see where an entry would be found. */
  searched: string[];
}

export interface CheckResult {
  root: string;
  reports: TargetReport[];
  skipped: SkippedTarget[];
  /** The targets that failed while others were checked. Left out when every target was checked. */
  failed?: FailedTarget[];
  /** Each `ignore` rule of the config with what it hides. Left out without rules. */
  ignoreRules?: IgnoreRuleUse[];
  /**
   * The `ignore` rules that match no finding. Left out when there are none, and for a run that
   * cannot tell: `partialConfig`, or a target that was skipped, was not checked, or whose entries are
   * build output.
   */
  unusedIgnoreRules?: IgnoreRule[];
}

function describeNodeEnv(target: Target, fromConfig: string | undefined): string {
  const nodeEnv = fromConfig ?? target.nodeEnv;
  if (nodeEnv === undefined) {
    return 'NODE_ENV not fixed, so both branches of a check are followed';
  }
  const from =
    fromConfig === undefined
      ? (target.nodeEnvFrom ?? "as the platform's build")
      : 'from the config';
  return `NODE_ENV ${nodeEnv} (${from})`;
}

/** What the build of the target replaces. `env.NODE_ENV` of the config wins over its `define`. */
function bundlingOf(
  target: Target,
  config: EdgefitConfig,
): Pick<Parameters<typeof resolveGraph>[0], 'alias' | 'define' | 'nodeEnv'> {
  const { alias } = target;
  const nodeEnv = config.env?.NODE_ENV ?? target.nodeEnv;
  if (nodeEnv === undefined || target.define === undefined) {
    return { alias, nodeEnv, define: target.define };
  }
  const { 'process.env.NODE_ENV': _covered, ...define } = target.define;
  return { alias, nodeEnv, define };
}

/** The levels and ignore rules of the config, the options that the project sets, and the reviewed data that the findings read. */
function findingOptions(
  target: Target,
  config: EdgefitConfig,
  optionsSet: NonNullable<FindingOptions['optionsSet']>,
  ruleMatches: RuleMatches,
): FindingOptions {
  return {
    target,
    levels: { ...defaultLevels, ...config.levels },
    ignore: config.ignore ?? [],
    ruleMatches,
    suggestions: loadSuggestions(),
    unreached: loadUnreached(),
    optionsSet,
  };
}

/** The options of the scan of one target. A file lists each option path that the data names and it sets. */
function scanOptionsOf(
  target: Target,
  bundling: ReturnType<typeof bundlingOf>,
  isBuilt: boolean,
  options: CheckOptions,
): Parameters<typeof scanModules>[3] {
  return {
    trace: !isBuilt,
    lazyNodeImports: target.lazyNodeImports,
    // Build output may be deployed as it is, so a load in it need not go through a bundler again.
    failsBuildOnMissing: target.failsBuildOnMissing === true && !isBuilt,
    ...bundling,
    leaveOutMissingPeers: options.missingPeersAsNotes,
    byExport: options.byExport,
    optionPaths: unreachedOptionPaths(loadUnreached()),
    loadOnlyGlobals: loadOnlyGlobals(target),
    globalScope: globalScopeOf(target),
  };
}

async function resolveFor(
  target: Target,
  options: Omit<Parameters<typeof resolveGraph>[0], 'platform' | 'plugins' | 'runtimeSchemes'>,
): ReturnType<typeof resolveGraph> {
  try {
    return await resolveGraph({
      ...options,
      platform: target.resolvePlatform,
      plugins: target.resolvePlugins,
      runtimeSchemes: target.runtimeSchemes,
    });
  } catch (error) {
    throw target.resolveReport?.explain(error) ?? error;
  }
}

/**
 * Build output holds the code of the project and of its packages in the same files, so an option
 * name that a file sets can come from a package.
 */
const optionsSetOf = (
  scanned: ReturnType<typeof scanModules>,
  isBuilt: boolean,
): NonNullable<FindingOptions['optionsSet']> => (isBuilt ? new Set<string>() : scanned.optionsSet);

/**
 * Whether a target is checked from source code. Build output does not say which package its code
 * is from, so an `ignore` rule for a package cannot match there. A wrangler config with `no_bundle`,
 * as the Vite plugin writes it next to its output, uploads code that is built already.
 */
function readsSource(target: Target, own: TargetEntries | undefined, root: string): boolean {
  return (
    own !== undefined &&
    own.entries.length > 0 &&
    !own.built &&
    target.failsBuildOnMissing !== false &&
    !own.entries.some(entry => isBuildOutput(root, entry))
  );
}

async function checkTarget(
  target: Target,
  { entries, source, notes: entryNotes, built }: TargetEntries,
  root: string,
  options: CheckOptions,
  ruleMatches: RuleMatches,
): Promise<TargetReport> {
  const config = options.config ?? {};
  const conditions = [...(config.conditions ?? []), ...target.info.conditions];
  const bundling = bundlingOf(target, config);
  const graph = await resolveFor(target, { root, entries, conditions, ...bundling });
  const isBuilt = built || entries.some(entry => isBuildOutput(root, entry));
  const scanned = scanModules(
    graph,
    root,
    target.globals,
    scanOptionsOf(target, bundling, isBuilt, options),
  );
  const { modules, notes, supplied } = shownModules(scanned.modules, root, isBuilt);
  const optionsSet = optionsSetOf(scanned, isBuilt);
  const { findings, guarded, ignored } = collectFindings(
    modules,
    findingOptions(target, config, optionsSet, ruleMatches),
  );
  return {
    target: {
      ...target.info,
      settings: `${target.info.settings}, entries from ${source}, ${describeNodeEnv(target, config.env?.NODE_ENV)}`,
      conditions,
      notes: [
        ...target.info.notes,
        ...entryNotes,
        ...(target.resolveReport?.notes() ?? []),
        ...notes,
      ],
    },
    entries: graph.entries.map(toPosix),
    modules: graph.modules.size,
    findings,
    guarded,
    ignored,
    supported: options.includeSupported === true ? collectSupported(modules, target) : [],
    suppliedLoads: supplied,
    ...(options.missingPeersAsNotes === true ? { missingPeers: missingPeersOf(graph) } : {}),
  };
}

/** Scans a project from its entry and reports runtime APIs each target does not fully support. */
export async function check(options: CheckOptions = {}): Promise<CheckResult> {
  const root = path.resolve(options.root ?? process.cwd());
  const config = options.config ?? {};
  const targets = await createTargets(config.targets ?? ['workerd'], root, config);
  const built = options.built;
  const entries: (TargetEntries | undefined)[] =
    built === undefined
      ? entriesFor(root, targets, config)
      : targets.map(() => ({ ...builtEntries(root, built), source: '--built', built: true }));
  const pending: { key: TargetKey; report: Promise<TargetReport> }[] = [];
  const skipped: SkippedTarget[] = [];
  const matches: RuleMatches = new Map();
  for (const [index, target] of targets.entries()) {
    const own = entries[index];
    if (own === undefined) {
      skipped.push({ key: target.info.key, searched: target.entries.searched });
    } else {
      const report = checkTarget(target, own, root, options, matches);
      pending.push({ key: target.info.key, report });
    }
  }
  const { reports, failed } = await settleTargets(pending);
  const judged =
    options.partialConfig !== true &&
    failed.length === 0 &&
    targets.every((target, index) => readsSource(target, entries[index], root));
  return {
    root,
    reports,
    skipped,
    ...(failed.length > 0 ? { failed } : {}),
    ...ruleResults(config.ignore ?? [], matches, judged),
  };
}

/** 2 when a target could not be checked, 1 when there are errors, else 0. */
export function exitCodeOf(result: CheckResult): number {
  if ((result.failed ?? []).length > 0) {
    return 2;
  }
  return countLevels(result).errors > 0 ? 1 : 0;
}

export function countLevels(result: CheckResult): { errors: number; warnings: number } {
  const findings = result.reports.flatMap(report => report.findings);
  return {
    errors: findings.filter(finding => finding.level === 'error').length,
    warnings: findings.filter(finding => finding.level === 'warning').length,
  };
}
