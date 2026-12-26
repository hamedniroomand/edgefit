import type { Target } from '@/targets/index.ts';
import type { Usage } from '@/types.ts';

import type { Classification } from './classify.ts';

export const unreadUrlReason = 'a module from a URL is not read, so what it uses is not checked';

export function isUrl(specifier: string): boolean {
  return /^https?:\/\//u.test(specifier);
}

/**
 * The modules from a URL that the bundler keeps out of the graph, by how the code writes each one:
 * the URL itself, or a key of an import map that leads to it.
 */
export function urlSpecifiers(
  externals: readonly string[],
  written: ReadonlyMap<string, string> = new Map(),
): Map<string, string> {
  return new Map(
    externals
      .filter(item => isUrl(item))
      .flatMap(url => [
        [url, url],
        [written.get(url) ?? url, url],
      ]),
  );
}

const replaceUrl: Classification['suggestion'] = {
  kind: 'change',
  text: 'Install the package from npm, or copy the file into the project and import it by its path.',
  source: 'https://edgefit.kitdev.space/guide/limitations#jsr-packages-and-modules-from-a-url',
};

/** A load fails on a target that does not load modules from a URL. The others load what is not read. */
export function classifyUrl(usage: Usage, target: Target): Classification {
  const error = target.urlImportError;
  if (error === undefined) {
    const detail = `cannot be checked statically: ${unreadUrlReason}`;
    return { category: 'unknown', detail, source: undefined, absent: false };
  }
  const fails = usage.onDemand === true ? 'the `import()` fails' : 'the code does not start';
  return {
    category: 'unsupported',
    detail: `is a module from a URL, which does not load on ${target.info.platform}: ${fails} (${error})`,
    source: undefined,
    absent: true,
    suggestion: replaceUrl,
  };
}
