import type { Finding, IgnoreRule } from '@/types.ts';

/**
 * The rules that match a finding in one run, over all its targets, each with the number of findings
 * that it hides. A rule that is not a key matches nothing.
 */
export type RuleMatches = Map<IgnoreRule, number>;

export interface IgnoreRuleUse {
  rule: IgnoreRule;
  /** Uses that the rule keeps out of the reports, counted like `ignored`. */
  hidden: number;
}

function matchesPattern(pattern: string | undefined, value: string): boolean {
  if (pattern === undefined) {
    return true;
  }
  return pattern.endsWith('*') ? value.startsWith(pattern.slice(0, -1)) : pattern === value;
}

function matchingRules(
  rules: readonly IgnoreRule[],
  owner: string,
  api: string,
): readonly IgnoreRule[] {
  return rules.filter(rule => matchesPattern(rule.package, owner) && matchesPattern(rule.api, api));
}

/**
 * Marks the rules that match a use with a finding, also one that a report never shows because its
 * category is `off` or a member stands for it. Removing such a rule is then never advised.
 */
export function noteMatches(
  matches: RuleMatches | undefined,
  rules: readonly IgnoreRule[],
  owner: string,
  api: string,
): void {
  for (const rule of matchingRules(rules, owner, api)) {
    matches?.set(rule, matches.get(rule) ?? 0);
  }
}

/** The findings that no rule matches. Each rule that matches a finding counts it, so the order of the rules does not matter. */
export function dropIgnored(
  findings: readonly Finding[],
  rules: readonly IgnoreRule[],
  matches: RuleMatches | undefined,
): Finding[] {
  return findings.filter(finding => {
    const found = matchingRules(rules, finding.package?.name ?? '.', finding.api);
    for (const rule of found) {
      matches?.set(rule, (matches.get(rule) ?? 0) + 1);
    }
    return found.length === 0;
  });
}

/**
 * What the run says about the rules of the config. `judged` is false when a part of the config did
 * not run, because a rule can be for that part.
 */
export function ruleResults(
  rules: readonly IgnoreRule[],
  matches: RuleMatches,
  judged: boolean,
): { ignoreRules?: IgnoreRuleUse[]; unusedIgnoreRules?: IgnoreRule[] } {
  if (rules.length === 0) {
    return {};
  }
  const unused = judged ? rules.filter(rule => !matches.has(rule)) : [];
  return {
    ignoreRules: rules.map(rule => ({ rule, hidden: matches.get(rule) ?? 0 })),
    ...(unused.length > 0 ? { unusedIgnoreRules: unused } : {}),
  };
}
