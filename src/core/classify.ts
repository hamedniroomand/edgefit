import { isSyntheticLeaf, schemeOf } from '@/data/builtins.ts';
import type { LookupResult, OptionMatch, Status } from '@/data/dump.ts';
import { isRuntimeGlobal } from '@/extract/kept-checks.ts';
import type { Target } from '@/targets/index.ts';
import type { Category, PassedKey, Suggestion, Usage } from '@/types.ts';

import { classifyUrl } from './url-imports.ts';

export interface Classification {
  category: Category;
  detail: string;
  source: string | undefined;
  /** The target lacks the API, so code that checks for it first never reaches it. */
  absent: boolean;
  /** A change to a setting or to the code that makes this go away. The target is not added yet. */
  suggestion?: Omit<Suggestion, 'target'>;
  /** The API fails because the call is in global scope. */
  globalScope?: true;
  /** The call throws where it fails, whatever the category, so a `catch` around it takes the error. */
  throws?: true;
}

const categoryByStatus: Partial<Record<Status, Category>> = {
  unsupported: 'unsupported',
  mocked: 'mocked',
  mismatch: 'mismatch',
  uncovered: 'unknown',
};

function describe(result: LookupResult): string {
  if (result.status === 'uncovered') {
    return 'is not covered by the compatibility data';
  }
  return result.note ?? `is ${result.status} on the target`;
}

/** Whether a key the call passes matches `option`: the key, and the value when the option names one. */
function matches(option: OptionMatch, passed: PassedKey): boolean {
  return typeof option === 'string'
    ? passed.key === option
    : passed.key === option.key && (option.value === undefined || passed.value === option.value);
}

/** The options that fail which the call passes. */
function passedOptions(usage: Usage, options: readonly OptionMatch[]): OptionMatch[] {
  const passed = usage.passedKeys ?? [];
  return options.filter(option => passed.some(key => matches(option, key)));
}

/** A usage that only counts for options, on an API without them, or a call that passes none that fail. */
function isOptionMiss(usage: Usage, result: LookupResult): boolean {
  return result.options === undefined
    ? usage.onlyForOptions === true
    : passedOptions(usage, result.options).length === 0;
}

/**
 * A call that passes an option that fails with every setting, such as `ALPNProtocols` for
 * `tls.connect` on workerd, always throws, so it is `unsupported`. An option that a flag can turn
 * off stays at the category of its status.
 */
function alwaysFails(usage: Usage, result: LookupResult): boolean {
  return (
    result.options !== undefined &&
    passedOptions(usage, result.options).some(
      option => typeof option === 'string' || option.gate === undefined,
    )
  );
}

/**
 * Whether a usage says nothing about support: a call that only counts for options, or an API
 * that fails only for some options, so a call that passes none of them is not a proof. A read of a
 * global that only counts at load says nothing when it does not run at load. `own` says that the
 * usage is in the project's own code.
 */
export function dependsOnOptions(usage: Usage, target: Target, own = false): boolean {
  if (usage.api === undefined) {
    return usage.onlyForOptions === true;
  }
  const result = target.lookup(usage.api);
  return (
    usage.onlyForOptions === true ||
    usage.onlyGlobalScope === true ||
    result.options !== undefined ||
    isLazyRead(usage, result, own)
  );
}

/**
 * A read of a global that the target lacks, when the data says that only a read of the plain name
 * as the module loads is a finding. Such a read often sits behind an environment check that
 * edgefit cannot read: the module loads, and the read runs only on a runtime that has the global.
 * `loadOnly: 'bare'` limits a read of the plain name to a read at load. `loadOnly: true` also
 * limits every other read, because a read through the global object gives `undefined` and does
 * not throw. In the project's own code, `loadOnly: 'bare'` does not limit a read of `Deno` or
 * `Bun`, unless the file sets that global itself or keeps a check of it, see `handledByFile`.
 */
function isLazyRead(usage: Usage, result: LookupResult, own: boolean): boolean {
  const { loadOnly } = result;
  if (loadOnly === 'bare') {
    const reported = own && isRuntimeGlobal(usage.api?.path[0]) && usage.handledByFile !== true;
    return usage.bare === true && usage.atLoad !== true && !reported;
  }
  return loadOnly === true && !(usage.bare === true && usage.atLoad === true);
}

/**
 * A call that works only while the module loads fails in a request. As the module loads it fails
 * while the gate is closed, and a top-level `await` of work on the event loop never finishes.
 *
 * A function of a package may run either way, as `ajv.compile(schema)` does: it works at the top of
 * a module and throws in a handler. The user of the package decides, so that is only a warning.
 */
function classifyStartup(
  usage: Usage,
  result: LookupResult,
  own: boolean,
): Classification | undefined {
  const { startup } = result;
  const { startupCall } = usage;
  if (startup === undefined || startupCall === undefined) {
    return undefined;
  }
  const open = startup.open === true;
  const later = startupCall === 'function' || startupCall === 'request';
  const hangs = startupCall === 'await' && startup.gate.asynchronous === true;
  if (open && !later && !hangs) {
    return undefined;
  }
  const { source, suggestion, gate, note } = startup;
  const failure = { source, absent: false, throws: true as const };
  if (open && startupCall === 'function' && !own) {
    const detail = 'works only in a call as a module loads, and throws in a request';
    return { ...failure, category: 'mismatch', detail };
  }
  if (later) {
    return { ...failure, category: startup.status, detail: note };
  }
  const detail = open
    ? 'does not finish in a top-level await as the module loads'
    : `is not allowed before compatibility date ${gate.date}, also as the module loads`;
  return {
    ...failure,
    category: startup.status,
    detail,
    ...(suggestion === undefined ? {} : { suggestion }),
  };
}

function classifyApi(usage: Usage, target: Target, own: boolean): Classification | undefined {
  if (usage.api === undefined) {
    return undefined;
  }
  const result = target.lookup(usage.api);
  if (usage.globalScope === true && result.globalScope !== undefined) {
    const { note: detail, source } = result.globalScope;
    return { category: 'unsupported', detail, source, absent: false, globalScope: true };
  }
  const late = classifyStartup(usage, result, own);
  if (late !== undefined) {
    return late;
  }
  if (usage.onlyGlobalScope === true) {
    return undefined;
  }
  const statusCategory = categoryByStatus[result.status];
  if (
    statusCategory === undefined ||
    isOptionMiss(usage, result) ||
    isLazyRead(usage, result, own)
  ) {
    return undefined;
  }
  const category = alwaysFails(usage, result) ? 'unsupported' : (result.category ?? statusCategory);
  return {
    category,
    detail: describe(result),
    source: result.source,
    absent: result.absent === true,
    ...(result.suggestion === undefined ? {} : { suggestion: result.suggestion }),
  };
}

/**
 * A dynamic access is only worth reporting when it could reach something unsupported,
 * and only once: if the API it starts from is itself unsupported, that finding covers it.
 */
function classifyDynamic(usage: Usage, target: Target, own: boolean): Classification | undefined {
  const reason = usage.reason ?? 'it cannot be analyzed statically';
  // An export adds no way to reach a global that any code does not already have. The use site is checked.
  if (
    usage.exported === true &&
    usage.api?.module === '*globals*' &&
    target.lookup(usage.api).status === 'supported'
  ) {
    return undefined;
  }
  if (usage.api !== undefined) {
    const result = target.lookup(usage.api);
    // A leaf such as `(dynamic)` names this very usage, so no other finding covers it.
    const leaf = isSyntheticLeaf(usage.api.path);
    if (leaf && result.status !== 'supported') {
      return classifyApi(usage, target, own);
    }
    // An API that fails only for some options has a finding only for a call that passes one.
    const covered = result.status !== 'supported' && result.options === undefined;
    if (!leaf && (covered || !target.hasProblemsBelow(usage.api))) {
      return undefined;
    }
  }
  return {
    category: 'unknown',
    detail: `cannot be checked statically: ${reason}`,
    source: undefined,
    absent: false,
  };
}

/**
 * A read of a file that the package ships fails where the deployed code holds only the bundle. A
 * target that lacks the read itself reports the API, so the read adds nothing there.
 */
function classifyFile(usage: Usage, target: Target): Classification | undefined {
  return target.hasPackageFiles !== false ||
    usage.api === undefined ||
    target.lookup(usage.api).status !== 'supported'
    ? undefined
    : {
        category: 'unsupported',
        detail: 'reads a file of its own package, which the deployed code does not include',
        source: undefined,
        absent: false,
      };
}

const schemeOwners = { bun: 'Bun', cloudflare: 'Cloudflare Workers' } as const;

function classifyModule(usage: Usage, target: Target): Classification | undefined {
  const scheme = schemeOf(usage.display);
  if (scheme === undefined || target.runtimeSchemes.includes(scheme)) {
    return undefined;
  }
  const broken = usage.breaksBuild === true ? ', so the build fails' : '';
  return {
    category: 'unsupported',
    detail: `is a ${schemeOwners[scheme]} module, which ${target.info.platform} does not have${broken}`,
    source: undefined,
    absent: true,
  };
}

/** `own` says that the usage is in the project's own code, not in a package or in build output. */
export function classify(usage: Usage, target: Target, own = false): Classification | undefined {
  switch (usage.kind) {
    case 'api': {
      return classifyApi(usage, target, own);
    }
    case 'dynamic': {
      return classifyDynamic(usage, target, own);
    }
    case 'mocked': {
      return {
        category: 'mocked',
        detail: usage.reason ?? 'is mocked',
        source: undefined,
        absent: false,
      };
    }
    case 'module': {
      return classifyModule(usage, target);
    }
    case 'file': {
      return classifyFile(usage, target);
    }
    case 'url': {
      return classifyUrl(usage, target);
    }
    case 'native': {
      return target.loadsNativeAddons === true
        ? undefined
        : {
            category: 'unsupported',
            detail: 'is a native addon, which this target cannot load',
            source: undefined,
            absent: true,
          };
    }
    default: {
      throw new Error(`Unknown usage kind: ${String(usage.kind)}`);
    }
  }
}
