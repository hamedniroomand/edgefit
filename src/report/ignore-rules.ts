import type { CheckResult } from '@/core/check.ts';
import type { IgnoreRule } from '@/types.ts';

/** The rule as it looks in a config, without its reason: `{ package: 'chokidar' }`. */
function ruleName({ package: owner, api }: IgnoreRule): string {
  const fields = Object.entries({ package: owner, api }).flatMap(([name, value]) =>
    value === undefined ? [] : [`${name}: '${value}'`],
  );
  return `{ ${fields.join(', ')} }`;
}

export function unusedRuleMessage(rule: IgnoreRule): string {
  return `ignore rule ${ruleName(rule)} matches no finding. Remove it, or check its spelling.`;
}

/** One line for each rule that is not reported as unused: what it hides, and why. */
export function hiddenRuleLines(result: CheckResult): string[] {
  const unused = new Set(result.unusedIgnoreRules);
  return (result.ignoreRules ?? [])
    .filter(({ rule }) => !unused.has(rule))
    .map(({ rule, hidden }) => {
      const reason = rule.reason === undefined ? '' : `: ${rule.reason}`;
      const noun = hidden === 1 ? 'finding' : 'findings';
      return `ignore rule ${ruleName(rule)} hides ${hidden} ${noun}${reason}`;
    });
}
