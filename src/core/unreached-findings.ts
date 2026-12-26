import { findUnreached } from '@/data/unreached.ts';
import type { UnreachedEntry } from '@/data/unreached.ts';
import type { Finding, Usage } from '@/types.ts';

import type { FindingOptions, ModuleUsages } from './findings.ts';

const noOptionsSet: ReadonlySet<string> = new Set();

/** The entry of the unreached data that names this usage of a package file. */
export function unreachedFor(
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

/** What a finding takes from the entry of the unreached data that matches it. */
export function fromEntry(
  entry: UnreachedEntry | undefined,
  level: Finding['level'],
  detail: string,
  guarded: boolean,
): Pick<Finding, 'level' | 'detail' | 'unreached' | 'condition'> {
  if (entry === undefined) {
    return { level, detail };
  }
  const { when, reason, source } = entry;
  if (when === undefined) {
    return { level, detail, unreached: { reason, source } };
  }
  // A guarded finding fails nothing already, so the condition adds nothing to it.
  return guarded
    ? { level, detail }
    : {
        level: 'warning',
        detail: `${detail} (runs only when ${when})`,
        condition: { when, reason, source },
      };
}
