import { URL } from 'node:url';

import { readDataFile } from '@/data/data-directory.ts';
import { globalScopeForms } from '@/data/dump.ts';
import type { GlobalScopeForm, OptionMatch, StartupGate } from '@/data/dump.ts';
import { findSource } from '@/data/manifest.ts';
import type { TargetKey } from '@/types.ts';

import type { CompatEntry, CompatProvider } from './provider.ts';

interface OverrideEntry {
  /** `supported` silences matrix differences that are not behavior differences, such as `process.versions.*`. */
  status: CompatEntry['status'];
  note: string;
  /** Path of the runtime source file, relative to the source's URL. */
  source: string;
  /** Members of an overridden module that work. */
  except?: string[];
  /** The stub checks its arguments before it throws, which the runtime probe knows about. */
  validatesFirst?: boolean;
  /** The API is missing on the target and the code works without it, so the runtime probe does not take a missing API as a stale entry. Only with status `supported`. */
  missingHarmless?: true;
  /**
   * The API does not exist on the target, as when the matrix lacks it, not a stub that throws.
   * Only with status `unsupported`: a mocked or mismatched API exists.
   */
  absent?: true;
  /** A finding only for a read of the plain name that runs as the module loads, see `LookupResult.loadOnly`. Only with `absent`. */
  loadOnly?: 'bare';
  /** The options that make a call fail. Only with status `mismatch`. */
  options?: OptionMatch[];
  /** The API works, but a call in global scope throws. Only with status `supported`, on `apis`. */
  globalScope?: GlobalScopeForm;
  /** A call works only while the module loads, from this gate. Only with status `unsupported` or `mismatch`, on `apis`. */
  startup?: StartupGate;
}

/** A module that the matrix does not list but that loads on the target. Its members are not measured. */
interface PresentEntry {
  note: string;
  /** Path of the runtime source file, relative to the source's URL. */
  source: string;
}

interface OverridesFile {
  /** Keyed by module, e.g. `child_process`. */
  modules: Record<string, OverrideEntry>;
  /** Keyed by module, e.g. `v8`. An import of the module gives no finding; a member that no `apis` entry covers stays uncovered. */
  present?: Record<string, PresentEntry>;
  /** Keyed by module and member path, e.g. `fs.promises.watch`. */
  apis: Record<string, OverrideEntry>;
}

const literalTypes = new Set(['boolean', 'number', 'string']);

const isGate = (gate: unknown): boolean => {
  if (typeof gate !== 'object' || gate === null) {
    return false;
  }
  const { flag, date, disableFlag } = gate as Record<string, unknown>;
  return (
    typeof flag === 'string' &&
    typeof date === 'string' &&
    (disableFlag === undefined || typeof disableFlag === 'string')
  );
};

function isOptionMatch(item: unknown): item is OptionMatch {
  if (typeof item === 'string') {
    return true;
  }
  if (typeof item !== 'object' || item === null) {
    return false;
  }
  const { key, value, gate } = item as Record<string, unknown>;
  return (
    typeof key === 'string' &&
    (value === undefined || literalTypes.has(typeof value)) &&
    (gate === undefined || isGate(gate))
  );
}

/** The hand-written `options` of an entry, after a check of their type. */
function optionsOf(file: string, key: string, entry: OverrideEntry): OptionMatch[] | undefined {
  const options: unknown = entry.options;
  if (options === undefined) {
    return undefined;
  }
  const problem =
    entry.status === 'mismatch'
      ? undefined
      : `are allowed only with the status mismatch, and the status is ${entry.status}`;
  const shape =
    !Array.isArray(options) || options.length === 0
      ? 'must be a list with one item or more'
      : undefined;
  const item =
    Array.isArray(options) && !options.every(option => isOptionMatch(option))
      ? 'have an item of a wrong type. An item is a key, or an object with a key, a value that is a boolean, a number or a string, and a gate with a flag and a date'
      : undefined;
  const reason = problem ?? shape ?? item;
  if (reason !== undefined) {
    throw new Error(`${file}: the options of ${key} ${reason}.`);
  }
  return options as OptionMatch[];
}

/** The hand-written `loadOnly` of an entry, after a check of its value and its status. */
function loadOnlyOf(file: string, key: string, entry: OverrideEntry): 'bare' | undefined {
  const loadOnly: unknown = entry.loadOnly;
  if (loadOnly === undefined) {
    return undefined;
  }
  if (loadOnly !== 'bare' || entry.absent !== true || entry.status !== 'unsupported') {
    throw new Error(
      `${file}: the loadOnly of ${key} must be "bare", and only with the status unsupported and absent.`,
    );
  }
  return loadOnly;
}

/** The hand-written `globalScope` of an entry, after a check of its value and its status. */
function globalScopeOf(
  file: string,
  key: string,
  { globalScope, status }: OverrideEntry,
): GlobalScopeForm | undefined {
  if (globalScope === undefined) {
    return undefined;
  }
  if (!globalScopeForms.includes(globalScope) || status !== 'supported') {
    throw new Error(
      `${file}: the globalScope of ${key} must be one of ${globalScopeForms.join(', ')}, and only with the status supported.`,
    );
  }
  return globalScope;
}

/** The hand-written `startup` of an entry, after a check of its type and its status. */
function startupOf(file: string, key: string, entry: OverrideEntry): StartupGate | undefined {
  const { startup, status } = entry;
  if (startup === undefined) {
    return undefined;
  }
  if (!isGate(startup) || (status !== 'unsupported' && status !== 'mismatch')) {
    throw new Error(
      `${file}: the startup of ${key} must be a gate with a flag and a date, and only with the status unsupported or mismatch.`,
    );
  }
  return startup;
}

type Origin = { target: TargetKey; name: string; version: string; url: string };

/** The entry of the compatibility data for one hand-written override. */
function entryOf(
  { target, name, version, url }: Origin,
  module: string,
  path: string[],
  entry: OverrideEntry,
  status: CompatEntry['status'],
): CompatEntry {
  const key = [module, ...path].join('.');
  const options = optionsOf(`overrides/${target}.json`, key, entry);
  const loadOnly = loadOnlyOf(`overrides/${target}.json`, key, entry);
  const globalScope = globalScopeOf(`overrides/${target}.json`, key, entry);
  const startup = startupOf(`overrides/${target}.json`, key, entry);
  return {
    target,
    module,
    path,
    status,
    ...(startup === undefined ? {} : { startup }),
    ...(status === 'supported' && globalScope === undefined ? {} : { note: entry.note }),
    ...(globalScope === undefined ? {} : { globalScope }),
    ...(status === 'unsupported' && entry.absent === true ? { absent: true as const } : {}),
    ...(loadOnly === undefined ? {} : { loadOnly }),
    ...(status === 'mismatch' && options !== undefined ? { options } : {}),
    source: { provider: name, version, url: new URL(entry.source, `${url}/`).href },
  };
}

/**
 * Curated results from `data/overrides/<target>.json` for APIs that exist but throw or
 * no-op when called, or that a platform build lacks although the matrix has them (`absent`).
 * Tree sources such as the matrix only record whether an API exists.
 */
export function overridesProvider(target: TargetKey): CompatProvider<CompatEntry[]> {
  const name = `overrides/${target}`;
  return {
    name,
    load: (dataDirectory): CompatEntry[] => {
      const { url, versions } = findSource(dataDirectory, name);
      const file = readDataFile<OverridesFile>(dataDirectory, `overrides/${target}.json`);
      const version = versions[target] ?? 'unknown';

      const origin = { target, name, version, url };
      const toEntry = (
        module: string,
        path: string[],
        entry: OverrideEntry,
        status: CompatEntry['status'] = entry.status,
      ): CompatEntry => entryOf(origin, module, path, entry, status);
      const moduleEntries = Object.entries(file.modules).flatMap(([module, entry]) =>
        (entry.except ?? [])
          .map(member => toEntry(module, [member], entry, 'supported'))
          .concat(toEntry(module, [], entry)),
      );
      const apiEntries = Object.entries(file.apis).map(([key, entry]) => {
        const [module = key, ...path] = key.split('.');
        return toEntry(module, path, entry);
      });
      const presentEntries = Object.entries(file.present ?? {}).map(
        ([module, entry]): CompatEntry => ({
          target,
          module,
          path: [],
          status: 'supported',
          exact: true,
          source: { provider: name, version, url: new URL(entry.source, `${url}/`).href },
        }),
      );
      return [...moduleEntries, ...apiEntries, ...presentEntries];
    },
  };
}
