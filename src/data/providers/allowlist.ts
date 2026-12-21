import { readDataFile } from '@/data/data-directory.ts';
import { child } from '@/data/dump.ts';
import type { Dump, DumpNode } from '@/data/dump.ts';
import { findSource } from '@/data/manifest.ts';
import type { TargetKey } from '@/types.ts';

import type { CompatProvider, CompatTree } from './provider.ts';

interface AllowlistFile {
  /** Node built-ins that work: `true` for the whole module, or the members that do. */
  modules: Record<string, true | string[]>;
  /** Global names that exist. */
  globals: string[];
  /** ECMAScript builtins, which any V8 runtime has whether or not its docs list them. */
  languageGlobals: string[];
  /** Web globals the platform's own emulator has and its docs omit. */
  emulatorGlobals: string[];
  /** Globals the production witness measured in every entry of the platform and the docs omit. */
  witnessGlobals: string[];
  /** Globals that exist with only these members. */
  globalMembers: Record<string, string[]>;
}

const baselineFile = 'workers-nodejs-compat-matrix/baseline.json';
const globalsKey = '*globals*';

function withoutNodePrefix(dump: Dump): Dump {
  return Object.fromEntries(
    Object.entries(dump).map(([key, node]) => [key.replace(/^node:/u, ''), node]),
  );
}

/** A node keeping only `members`, at the top and below `default`, which is how modules are dumped. */
function pickMembers(node: DumpNode | undefined, members: readonly string[]): DumpNode {
  const keep = (source: DumpNode | undefined): Record<string, DumpNode> => {
    const kept: Record<string, DumpNode> = {};
    for (const key of ['*self*', ...members]) {
      const value = child(source, key);
      if (value !== undefined) {
        kept[key] = value;
      }
    }
    return kept;
  };
  const inner = child(node, 'default');
  return { ...keep(node), ...(inner === undefined ? {} : { default: keep(inner) }) };
}

/** The global object: each global the lists name, and the listed members of the others. */
function globalsOf(allowed: AllowlistFile, baseGlobals: DumpNode | undefined): DumpNode {
  const globals: Record<string, DumpNode> = {
    '*self*': child(baseGlobals, '*self*') ?? 'object',
  };
  for (const global of [
    ...allowed.globals,
    ...allowed.languageGlobals,
    ...allowed.emulatorGlobals,
    ...allowed.witnessGlobals,
  ]) {
    const node = child(baseGlobals, global);
    if (node !== undefined) {
      globals[global] = node;
    }
  }
  for (const [global, members] of Object.entries(allowed.globalMembers)) {
    const node = child(baseGlobals, global);
    if (node !== undefined) {
      globals[global] = pickMembers(node, members);
    }
  }
  return globals;
}

/**
 * A runtime with no dump of its own, described by what its docs allow: the Node baseline with
 * everything not listed removed. A module or global the list omits then reads as missing, so a
 * list that falls behind the platform under-reports support instead of over-reporting it.
 */
export function allowlistProvider(target: TargetKey): CompatProvider<CompatTree> {
  const name = `allowlist/${target}`;
  return {
    name,
    load: (dataDirectory): CompatTree => {
      const source = findSource(dataDirectory, name);
      const allowed = readDataFile<AllowlistFile>(dataDirectory, `allowlists/${target}.json`);
      const baseline = withoutNodePrefix(readDataFile<Dump>(dataDirectory, baselineFile));

      const runtime: Dump = {};
      for (const [module, allow] of Object.entries(allowed.modules)) {
        const node = baseline[module];
        if (node !== undefined) {
          runtime[module] = allow === true ? node : pickMembers(node, allow);
        }
      }
      runtime[globalsKey] = globalsOf(allowed, baseline[globalsKey]);

      return {
        baseline,
        runtime,
        source: {
          provider: name,
          version: source.versions[target] ?? 'unknown',
          url: source.url,
        },
      };
    },
  };
}
