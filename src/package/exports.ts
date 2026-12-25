import type { Finding } from '@/types.ts';

import type { EntryFinding, ExportFinding, ExportResult } from './result.ts';

/** The part of a finding that a package result keeps. */
export function entryFinding(finding: Finding): ExportFinding {
  return {
    api: finding.api,
    category: finding.category,
    level: finding.level,
    detail: finding.detail,
  };
}

/** Whether a file is the entry that edgefit writes to import a subpath. */
const isEntryFile = (file: string | undefined): boolean => file?.startsWith('.edgefit/') === true;

/**
 * A finding that counts for an entry. The entry file is left out of the chain and of the place:
 * it is not part of the package, and each subpath has its own.
 */
export function stayingFinding(finding: Finding): EntryFinding {
  const { location, chain, suggestion } = finding;
  return {
    ...entryFinding(finding),
    ...(isEntryFile(location.file) ? {} : { location }),
    chain: isEntryFile(chain[0]) ? chain.slice(1) : chain,
    ...(suggestion === undefined ? {} : { suggestion }),
  };
}

/** The findings that only some exports reach, by export. Errors come first, then the names in order. */
export function resultsByExport(findings: readonly Finding[]): ExportResult[] {
  const byName = new Map<string, ExportResult>();
  for (const finding of findings) {
    for (const name of finding.exports ?? []) {
      const found = byName.get(name) ?? { name, level: finding.level, findings: [] };
      found.findings.push(entryFinding(finding));
      if (finding.level === 'error') {
        found.level = 'error';
      }
      byName.set(name, found);
    }
  }
  return [...byName.values()].toSorted(
    (a, b) =>
      Number(b.level === 'error') - Number(a.level === 'error') || a.name.localeCompare(b.name),
  );
}
