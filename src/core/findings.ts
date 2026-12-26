import { memberPath } from '@/data/compat-index.ts';
import { findSuggestion } from '@/data/suggestions.ts';
import type { SuggestionData } from '@/data/suggestions.ts';
import { findUnreached } from '@/data/unreached.ts';
import type { UnreachedEntry } from '@/data/unreached.ts';
import type { Target } from '@/targets/index.ts';
import type {
  Category,
  Finding,
  IgnoreRule,
  Level,
  PackageInfo,
  Suggestion,
  TargetKey,
  Usage,
} from '@/types.ts';

import { classify, dependsOnOptions } from './classify.ts';
import type { Classification } from './classify.ts';
import { group } from './finding-groups.ts';
import { dropIgnored, noteMatches } from './ignore-rules.ts';
import type { RuleMatches } from './ignore-rules.ts';
import {
  isAfterMissingModule,
  isAfterThrowingCall,
  isFailedCheck,
  isOtherGlobal,
  isOtherRuntime,
  isShadowedPolyfill,
  undefinedDetail,
} from './target-branches.ts';

/** Re-exported so the check reads the shipped suggestions through the same module that applies them. */
export { loadSuggestions } from '@/data/suggestions.ts';
export { loadUnreached, unreachedOptionPaths } from '@/data/unreached.ts';
export { readStoredModules } from './stored-modules.ts';
export { findingKey } from './finding-groups.ts';
export { ruleResults } from './ignore-rules.ts';
export type { IgnoreRuleUse, RuleMatches } from './ignore-rules.ts';

export const defaultLevels: Record<Category, Level> = {
  unsupported: 'error',
  mocked: 'error',
  mismatch: 'warning',
  web: 'warning',
  unknown: 'warning',
};

export interface ModuleUsages {
  file: string;
  package: PackageInfo | undefined;
  /** The code is build output with no original file in the project: see `Finding.buildOutput`. */
  buildOutput?: true;
  chain: string[];
  usages: Usage[];
}

/** Whether the module is code of the project: no package owns it, and it is not build output. */
const isOwnCode = (module: ModuleUsages): boolean =>
  module.package === undefined && module.buildOutput !== true;

export interface FindingOptions {
  target: Target;
  levels: Record<Category, Level>;
  ignore: readonly IgnoreRule[];
  /** Filled with the rules of `ignore` that match, over every call that shares it. */
  ruleMatches?: RuleMatches;
  /** Reviewed fixes for packages and APIs. Findings get none without them. */
  suggestions?: SuggestionData;
  /** Cases of code a package ships that the target never runs. Matching findings are guarded. */
  unreached?: readonly UnreachedEntry[];
  /**
   * The options that a file of the project sets. An entry of the unreached data that names
   * options reads it. Empty for build output. Without it, such an entry always applies.
   */
  optionsSet?: ReadonlySet<string>;
}

/** A reached API the target fully supports. */
export interface SupportedApi {
  api: string;
  /** Owning package, or `undefined` for the project's own code. */
  package: PackageInfo | undefined;
  buildOutput?: true;
}

export interface FindingSet {
  findings: Finding[];
  /** Findings in code that only runs when the API exists. They never fail a check. */
  guarded: Finding[];
  ignored: number;
}

/**
 * Drops `node:fs` when the same file also has a finding for a member such as `node:fs.watch`,
 * so an unsupported module is not reported twice for one use. A guarded member hides an unknown
 * module, because the data says nothing about either. It does not hide an unknown member, such as
 * `v8.startupSnapshot`, because a use of that member can throw or pass the member on.
 */
function withoutRedundantModules(
  findings: readonly Finding[],
  moduleRoots: ReadonlySet<Finding>,
): Finding[] {
  return findings.filter(
    finding =>
      !findings.some(
        other =>
          other !== finding &&
          other.location.file === finding.location.file &&
          other.category === finding.category &&
          (other.guarded !== true ||
            finding.guarded === true ||
            (finding.category === 'unknown' && moduleRoots.has(finding))) &&
          // A warning about a member does not stand for an error about its object.
          (other.givesUndefined !== true || finding.level === 'warning') &&
          other.api.startsWith(`${finding.api}.`),
      ),
  );
}

/**
 * A change to a setting comes first, because it is the smallest change. Then the reviewed fix for
 * the package or API. A warning that something cannot be checked has nothing to fix.
 */
function suggest(
  module: ModuleUsages,
  usage: Usage,
  classification: Classification,
  options: FindingOptions,
): Suggestion | undefined {
  const target = options.target.info.key;
  if (classification.suggestion !== undefined) {
    return { ...classification.suggestion, target };
  }
  if (classification.category === 'unknown' || options.suggestions === undefined) {
    return undefined;
  }
  return findSuggestion(options.suggestions, {
    api: usage.display,
    package: module.package?.name,
    target,
    ...(classification.globalScope === true ? { globalScope: true } : {}),
  });
}

const noOptionsSet: ReadonlySet<string> = new Set();

function unreachedFor(
  module: ModuleUsages,
  usage: Usage,
  options: FindingOptions,
): UnreachedEntry | undefined {
  const version = module.package?.version;
  if (options.unreached === undefined || module.package === undefined || version === undefined) {
    return undefined;
  }
  return findUnreached(options.unreached, {
    package: module.package.name,
    version,
    file: usage.location.file,
    api: usage.display,
    target: options.target.info.key,
    optionsSet: options.optionsSet ?? noOptionsSet,
  });
}

/** Whether the code only runs if the API exists, or on another runtime, or with an option the project does not set. */
function isGuarded(
  usage: Usage,
  classification: Classification,
  target: Target,
  unreached: boolean,
): boolean {
  // A build that fails has no code to guard.
  if (usage.breaksBuild === true) {
    return false;
  }
  return (
    // A `catch` that does not throw again takes the throw of an API that exists and fails.
    (usage.caught === true &&
      (classification.category === 'unsupported' || classification.throws === true)) ||
    (usage.guarded === true &&
      (classification.absent || (usage.kind === 'api' && classification.category === 'unknown'))) ||
    isAfterMissingModule(usage, target) ||
    isAfterThrowingCall(usage, target) ||
    isOtherRuntime(usage, target) ||
    isOtherGlobal(usage, target) ||
    isFailedCheck(usage, target) ||
    isShadowedPolyfill(usage, target) ||
    usage.options !== undefined ||
    unreached
  );
}

function toFinding(
  module: ModuleUsages,
  usage: Usage,
  options: FindingOptions,
): Finding | undefined {
  const classification = classify(usage, options.target, isOwnCode(module));
  if (classification === undefined) {
    return undefined;
  }
  noteMatches(options.ruleMatches, options.ignore, module.package?.name ?? '.', usage.display);
  const level = options.levels[classification.category];
  if (level === 'off') {
    return undefined;
  }
  const target: TargetKey = options.target.info.key;
  const unreached = unreachedFor(module, usage, options);
  const guarded = isGuarded(usage, classification, options.target, unreached !== undefined);
  const suggestion = guarded ? undefined : suggest(module, usage, classification, options);
  const harmless = guarded ? undefined : undefinedDetail(usage, options.target);
  const detail = harmless ?? classification.detail;
  return {
    category: classification.category,
    level: harmless === undefined ? level : 'warning',
    api: usage.display,
    target,
    message: `${usage.display} ${detail}`,
    detail,
    package: module.package,
    location: usage.location,
    otherLocations: [],
    chain: module.chain,
    ...(classification.source === undefined ? {} : { source: classification.source }),
    ...(suggestion === undefined ? {} : { suggestion }),
    // A check only protects code from an API the target lacks, or may lack when the data does not say.
    // One that exists and throws still fails.
    // Code that only runs on another runtime is never reached, whatever it uses.
    ...(guarded ? { guarded: true as const } : {}),
    ...(harmless === undefined ? {} : { givesUndefined: true as const }),
    ...(usage.options === undefined ? {} : { options: usage.options }),
    ...(unreached === undefined
      ? {}
      : { unreached: { reason: unreached.reason, source: unreached.source } }),
    ...(usage.exports === undefined ? {} : { exports: usage.exports }),
    ...(module.buildOutput === true ? { buildOutput: true as const } : {}),
  };
}

const levelOrder: Record<Finding['level'], number> = { error: 0, warning: 1 };

function compareFindings(left: Finding, right: Finding): number {
  return (
    levelOrder[left.level] - levelOrder[right.level] ||
    (left.package?.name ?? '').localeCompare(right.package?.name ?? '') ||
    left.location.file.localeCompare(right.location.file) ||
    left.location.line - right.location.line ||
    left.location.column - right.location.column
  );
}

export function collectFindings(
  modules: readonly ModuleUsages[],
  options: FindingOptions,
): FindingSet {
  const raw = modules.flatMap(module => {
    const moduleRoots = new Set<Finding>();
    const findings = module.usages.flatMap(usage => {
      const finding = toFinding(module, usage, options);
      if (finding !== undefined && usage.api !== undefined && memberPath(usage.api).length === 0) {
        moduleRoots.add(finding);
      }
      return finding ?? [];
    });
    return withoutRedundantModules(findings, moduleRoots);
  });
  const kept = dropIgnored(raw, options.ignore, options.ruleMatches);
  return {
    findings: group(kept.filter(finding => finding.guarded !== true)).toSorted(compareFindings),
    guarded: group(kept.filter(finding => finding.guarded === true)).toSorted(compareFindings),
    ignored: raw.length - kept.length,
  };
}

/** Reached APIs that produce no finding because the target supports them, once per package. */
export function collectSupported(modules: readonly ModuleUsages[], target: Target): SupportedApi[] {
  const supported = new Map<string, SupportedApi>();
  for (const module of modules) {
    const own = isOwnCode(module);
    for (const usage of module.usages) {
      const key = `${usage.display}\0${module.package?.name ?? '.'}`;
      if (
        (usage.kind === 'api' || usage.kind === 'module') &&
        !supported.has(key) &&
        !dependsOnOptions(usage, target, own) &&
        classify(usage, target, own) === undefined
      ) {
        supported.set(key, {
          api: usage.display,
          package: module.package,
          ...(module.buildOutput === true ? { buildOutput: true as const } : {}),
        });
      }
    }
  }
  return [...supported.values()];
}
