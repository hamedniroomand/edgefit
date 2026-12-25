import path from 'node:path';

import { ResolveError } from '@/resolve/errors.ts';
import type { Target } from '@/targets/target.ts';
import type { DenoOptions, TargetKey } from '@/types.ts';

import { findDenoConfig, readDenoConfig } from './deno-config.ts';
import type { DenoConfig } from './deno-config.ts';
import { npmSpecifier } from './import-map.ts';
import { denoImportFallback } from './specifiers-plugin.ts';

/** What the target's own build does with the imports that only Deno reads. */
const builds: Partial<Record<TargetKey, { reads: string; before: string }>> = {
  workerd: { reads: 'Workers builds do not read', before: 'you deploy' },
  bun: { reads: 'Bun does not read', before: 'you run the project on Bun' },
  'vercel-edge': { reads: 'Vercel builds do not read', before: 'you deploy' },
};

interface Uses {
  map: boolean;
  specifier: boolean;
  /** What the map says for each import that did not resolve, by the specifier as written. */
  failed: Map<string, string | undefined>;
}

function notesOf(key: TargetKey, file: string, uses: Uses): string[] {
  const build = builds[key];
  if (build === undefined || !(uses.map || uses.specifier)) {
    return [];
  }
  const { reads, before } = build;
  return uses.map
    ? [
        `The imports of ${file} were applied. ${reads} them, so move them to package.json before ${before}.`,
      ]
    : [
        `The npm: and jsr: imports were read as Deno does. ${reads} them, so change them before ${before}.`,
      ];
}

function failureLine(file: string, specifier: string, mapped: string | undefined): string {
  const target = mapped ?? specifier;
  const source = mapped === undefined ? `"${specifier}"` : `"${specifier}" (${mapped} in ${file})`;
  if (npmSpecifier(target) === undefined) {
    return `${source} cannot be resolved for this target.`;
  }
  // `deno install` alone installs what deno.json lists, not what only the code names.
  const install = mapped === undefined ? 'deno install --entrypoint <entry>' : 'deno install';
  return `${source} is not in node_modules. Set "nodeModulesDir": "auto" in ${file} and run \`${install}\`.`;
}

/** Replaces the advice of a resolve error when the failed imports are ones that Deno reads. */
function explain(error: unknown, file: string, uses: Uses): unknown {
  if (!(error instanceof ResolveError)) {
    return error;
  }
  const isFailed = (text: string, specifier: string): boolean =>
    text === `Could not resolve "${specifier}"`;
  const lines = [...uses.failed]
    .filter(([specifier]) => error.messages.some(({ text }) => isFailed(text, specifier)))
    .map(([specifier, mapped]) => failureLine(file, specifier, mapped));
  if (lines.length === 0) {
    return error;
  }
  const others = error.messages.some(
    ({ text }) => ![...uses.failed.keys()].some(specifier => isFailed(text, specifier)),
  );
  const hint = [...(others && error.hint !== undefined ? [error.hint] : []), ...lines];
  return new ResolveError(error.message, hint.join('\n'), error.messages);
}

function withConfig(target: Target, config: DenoConfig): Target {
  const uses: Uses = { map: false, specifier: false, failed: new Map() };
  const file = path.basename(config.file);
  const plugin = denoImportFallback(config.importMap, config.members, {
    usedMap: () => {
      uses.map = true;
    },
    usedSpecifier: () => {
      uses.specifier = true;
    },
    failed: (specifier, mapped) => {
      uses.failed.set(specifier, mapped);
    },
  });
  return {
    ...target,
    resolvePlugins: [...(target.resolvePlugins ?? []), plugin],
    resolveReport: {
      notes: () => notesOf(target.info.key, file, uses),
      explain: error => explain(error, file, uses),
    },
  };
}

/** A deno.json that cannot be read must not stop a target that does not need it. */
function withUnread(target: Target, file: string, reason: string): Target {
  const line = `${path.basename(file)} could not be read, so its imports were not applied: ${reason}`;
  return {
    ...target,
    resolveReport: {
      notes: () => [],
      explain: error =>
        error instanceof ResolveError
          ? new ResolveError(
              error.message,
              [error.hint, line].filter(Boolean).join('\n'),
              error.messages,
            )
          : error,
    },
  };
}

/** Lets a target that is not Deno resolve what the project's deno.json maps. */
export function withDenoImports(target: Target, root: string, options: DenoOptions = {}): Target {
  const { configFile } = options;
  if (configFile === false) {
    return target;
  }
  const file = configFile === undefined ? findDenoConfig(root) : path.resolve(root, configFile);
  if (file === undefined) {
    return target;
  }
  try {
    return withConfig(target, readDenoConfig(file));
  } catch (error) {
    return withUnread(target, file, error instanceof Error ? error.message : String(error));
  }
}
