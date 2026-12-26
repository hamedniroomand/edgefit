import { UsageCollector } from '@/extract/usage-collector.ts';
import { lazyRequires } from '@/resolve/missing-requires.ts';
import { moduleName } from '@/resolve/optional-peers.ts';
import { jsrSpecifier } from '@/targets/deno/import-map.ts';
import type { Usage } from '@/types.ts';

import { isUrl, unreadUrlReason } from './url-imports.ts';

export { urlSpecifiers } from './url-imports.ts';

/**
 * Where the file imports a package. The metafile has no import locations. An import map key can be
 * a short word, so it only counts in quotes.
 */
function importOffset(source: string, specifier: string, key = specifier): number {
  const quoted = [`'${key}'`, `"${key}"`].map(text => source.indexOf(text));
  const inQuotes = quoted.find(offset => offset >= 0);
  return inQuotes === undefined ? Math.max(source.indexOf(specifier), 0) : inQuotes + 1;
}

/**
 * `jsr:` packages, which are kept out of the graph, and optional peer dependencies that are not
 * installed, as unknown usages. So is a module from a URL whose load the extraction did not see.
 */
export function uncheckedImports(
  file: string,
  source: string,
  externals: readonly string[],
  missingPeers: readonly string[] = [],
  missingRequires: readonly string[] = [],
  written: ReadonlyMap<string, string> = new Map(),
  seenUrls: ReadonlySet<string> = new Set(),
): Usage[] {
  const collector = new UsageCollector(file, source);
  for (const specifier of externals) {
    const name = jsrSpecifier(specifier)?.name;
    if (name !== undefined) {
      const offset = importOffset(source, specifier, written.get(specifier));
      const reason = `jsr:${name} is not read, because edgefit does not read the Deno cache or the vendor directory`;
      collector.dynamic(undefined, specifier, reason, offset);
    } else if (isUrl(specifier) && !seenUrls.has(specifier)) {
      // No load of it was found in the code, so it is not known how the file loads it.
      collector.dynamic(
        undefined,
        specifier,
        unreadUrlReason,
        importOffset(source, specifier, written.get(specifier)),
      );
    }
  }
  for (const specifier of missingPeers) {
    const reason = `optional peer dependency ${moduleName(specifier)} is not installed, so what it provides is not checked`;
    collector.dynamic(undefined, specifier, reason, importOffset(source, specifier));
  }
  if (missingRequires.length > 0) {
    const loads = lazyRequires(file, source);
    for (const specifier of new Set(missingRequires)) {
      const reason = `module ${moduleName(specifier)} is not installed, so what it provides is not checked`;
      for (const offset of loads.get(specifier) ?? []) {
        collector.dynamic(undefined, specifier, reason, offset);
      }
    }
  }
  return collector.usages;
}
