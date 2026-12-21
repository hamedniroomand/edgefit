import type { ApiRef, CheckCondition, GlobalCondition, RuntimeCondition } from '@/types.ts';

import type { ComputedKey } from './chain.ts';
import { holdsAfterWrites } from './cleared-globals.ts';
import { normalizeRef } from './refs.ts';

/** An API that is known to exist inside the code a check protects. */
export interface ApiGuard {
  kind: 'api';
  ref: ApiRef;
  /** The local name the check started from, so reassigning it can end the guard. */
  root: string | undefined;
  /** The name a computed read uses as its key: the guard covers only `obj[key]` with that name. */
  key?: ComputedKey;
  active: boolean;
}

/** The runtime is known inside the code a check protects. */
export interface RuntimeGuard {
  kind: 'runtime';
  condition: RuntimeCondition;
}

/** A global is known to be there (`present`) or not inside the code a check protects. */
export type GlobalGuard = {
  kind: 'global';
  condition: GlobalCondition;
};

/** The code never runs, because a bundler removes it: `process.env.NODE_ENV` is a constant. */
export interface DeadGuard {
  kind: 'dead';
  main?: boolean;
}

/** The API is known to be missing inside the code a check protects. */
export interface AbsentGuard {
  kind: 'absent';
  ref: ApiRef;
}

/** The code stores a value in a global that it only sets when the global is missing. */
export interface PolyfillGuard {
  kind: 'polyfill';
  ref: ApiRef;
}

/** The code runs only when an option that its function gets is set: `if (options.http2)`. */
export interface OptionGuard {
  kind: 'option';
  name: string;
}

/**
 * The code runs only after a call of `ref` returned, in a `try` whose `catch` stops the error: on
 * a target where the call throws, the `catch` takes over and the code never runs.
 */
export interface ThrowsGuard {
  kind: 'throws';
  ref: ApiRef;
}

/**
 * The code runs only when a check that needs all of `conditions` fails, as in the `else` of
 * `if (a && b)`: on a target where all of them hold, the code never runs.
 */
export interface FailedGuard {
  kind: 'failed';
  conditions: CheckCondition[];
}

/** What a `const` that another file exports tells when it is true and when it is false. */
export type HeldGuards = { whenTrue: readonly Guard[]; whenFalse: readonly Guard[] };

export type Guard =
  | ApiGuard
  | RuntimeGuard
  | GlobalGuard
  | DeadGuard
  | AbsentGuard
  | PolyfillGuard
  | OptionGuard
  | ThrowsGuard
  | FailedGuard;

/** Whether `ref` is `guard.ref` or something below it. */
function isCovered(guard: ApiGuard, ref: ApiRef): boolean {
  const target = normalizeRef(ref);
  return (
    guard.active &&
    guard.ref.module === target.module &&
    guard.ref.path.every((segment, index) => target.path[index] === segment)
  );
}

/** The guards in force at the point being visited. */
export class GuardStack {
  readonly #guards: Guard[] = [];
  /** How many enclosing `try` blocks in this function catch what they run. */
  #caught = 0;
  /** Missing-module error codes that an enclosing `catch` does not throw again. */
  #missing: ReadonlySet<string> = new Set();
  /** The modules that a load in an enclosing `try` block read, where the `catch` stops the error of a missing module. */
  #loaded: readonly string[] = [];
  /** What the last `scoped` block still held when it ended, for `exitOf`. */
  #exit: readonly Guard[] = [];
  /** What each `try` statement leaves for the code after it, see `leaveAfterTry`. */
  readonly #afterTry = new WeakMap<object, readonly Guard[]>();

  /** The globals that the file has set to a value that may be nullish, see `holdsAfterWrites`. */
  public readonly cleared = new Set<string>();

  /** Runs `body` with `guards` added, and removes them afterwards. */
  public readonly within = (guards: readonly Guard[], body: () => void): void => {
    const depth = this.#guards.length;
    this.#guards.push(...guards.filter(guard => holdsAfterWrites(guard, this.cleared)));
    try {
      body();
    } finally {
      this.#guards.length = depth;
    }
  };

  /** Runs `body`, which may add guards that last for the rest of a block. */
  public readonly scoped = (body: (add: (guards: readonly Guard[]) => void) => void): void => {
    const depth = this.#guards.length;
    try {
      body(guards => {
        this.#guards.push(...guards.filter(guard => holdsAfterWrites(guard, this.cleared)));
      });
      this.#exit = this.#guards.slice(depth);
    } finally {
      this.#guards.length = depth;
    }
  };

  /**
   * Runs `body`, which visits a block, and returns the guards that the block still held at its end:
   * what its guard clauses left. The guards are made in the scope of the block, so a name that the
   * block declares keeps its meaning.
   */
  public readonly exitOf = (body: () => void): readonly Guard[] => {
    this.#exit = [];
    body();
    return this.#exit;
  };

  /** Records the guards that hold after `node`, a `try` statement whose `catch` has a jump at its top level. */
  public readonly leaveAfterTry = (node: object, guards: readonly Guard[]): void => {
    this.#afterTry.set(node, guards);
  };

  /** The guards that hold after `node`, a `try` statement. */
  public readonly afterTry = (node: object): readonly Guard[] => this.#afterTry.get(node) ?? [];

  /** Runs `body` where a `catch` stops a missing module with one of `codes`, and not every error. */
  public readonly withinMissing = (codes: ReadonlySet<string>, body: () => void): void => {
    const previous = this.#missing;
    const loaded = this.#loaded;
    const next = new Set(previous);
    for (const code of codes) {
      next.add(code);
    }
    this.#missing = next;
    try {
      body();
    } finally {
      this.#missing = previous;
      this.#loaded = loaded;
    }
  };

  /** Whether a `catch` around this point stops a missing module with `code`. */
  public readonly missingCode = (code: string): boolean => this.#missing.has(code);

  /**
   * Marks `module` as loaded for the rest of the `try` block. When the module is missing, the load
   * throws, so the code after it does not run. A member that is missing from a module that is
   * there throws another error, which the `catch` does not stop.
   */
  public readonly loaded = (module: string): void => {
    this.#loaded = [...this.#loaded, module];
  };

  /** Whether `ref` is read after a load of its module that a `catch` stops when the module is missing. */
  public readonly afterLoad = (ref: ApiRef): boolean => this.#loaded.includes(ref.module);

  /** Runs `body` inside a `try` block whose `catch` stops the error. */
  public readonly caught = (body: () => void): void => {
    this.#caught += 1;
    try {
      body();
    } finally {
      this.#caught -= 1;
    }
  };

  /**
   * Runs `body` as code that may run later, outside the `try` blocks around it: a function's
   * body, or a promise nothing awaits.
   */
  public readonly deferred = (body: () => void): void => {
    const caught = this.#caught;
    const missing = this.#missing;
    const loaded = this.#loaded;
    this.#caught = 0;
    this.#missing = new Set();
    this.#loaded = [];
    try {
      body();
    } finally {
      this.#caught = caught;
      this.#missing = missing;
      this.#loaded = loaded;
    }
  };

  /** The guards in force now, without a guard that a write ended or that covers one computed key. */
  public readonly snapshot = (): Guard[] =>
    this.#guards.filter(guard => guard.kind !== 'api' || (guard.active && guard.key === undefined));

  public readonly drop = (name: string): void => {
    for (const guard of this.#guards) {
      if (guard.kind === 'api' && (guard.root === name || guard.key?.name === name)) {
        guard.active = false;
      }
    }
  };

  /** Whether a `catch` around this point stops an error from the code. */
  public readonly isCaught = (): boolean => this.#caught > 0;

  /** Whether `ref` is only used where it exists, or where a `catch` stops the error of its absence. */
  public readonly covers = (ref: ApiRef, key?: ComputedKey): boolean =>
    this.isCaught() ||
    this.#guards.some(
      guard =>
        guard.kind === 'api' &&
        (guard.key === undefined ||
          (guard.key.name === key?.name && guard.key.scope === key.scope)) &&
        isCovered(guard, ref),
    );

  /** Whether a check says `ref` is missing at this point. */
  public readonly absent = (ref: ApiRef): boolean =>
    this.#guards.some(
      guard =>
        guard.kind === 'absent' &&
        guard.ref.module === ref.module &&
        guard.ref.path.join('.') === ref.path.join('.'),
    );

  /** The globals that the code at this point stores a value in, each only when it is missing. */
  public readonly polyfills = (): ApiRef[] =>
    this.#guards.flatMap(guard => (guard.kind === 'polyfill' ? [guard.ref] : []));

  /** Whether a bundler removes the code at this point. */
  public readonly dead = (): boolean => this.#guards.some(guard => guard.kind === 'dead');

  /** Whether the code runs only when the file is the CommonJS entry module. */
  public readonly mainOnly = (): boolean =>
    this.#guards.some(guard => guard.kind === 'dead' && guard.main === true);

  /** The options that the code at this point runs only with. */
  public readonly options = (): string[] => [
    ...new Set(this.#guards.flatMap(guard => (guard.kind === 'option' ? [guard.name] : []))),
  ];

  /**
   * Runs `body` without the `throws` guards: a function declaration is hoisted, so it exists, and
   * can run, before the call that the guard waits for.
   */
  public readonly withoutThrows = (body: () => void): void => {
    const saved = [...this.#guards];
    this.#guards.length = 0;
    this.#guards.push(...saved.filter(guard => guard.kind !== 'throws'));
    try {
      body();
    } finally {
      this.#guards.length = 0;
      this.#guards.push(...saved);
    }
  };

  /** The APIs whose call must have returned for this point to run, see `ThrowsGuard`. */
  public readonly afterCalls = (): ApiRef[] =>
    this.#guards.flatMap(guard => (guard.kind === 'throws' ? [guard.ref] : []));

  /** What is known of the runtime at this point. */
  public readonly runtimes = (): RuntimeCondition[] =>
    this.#guards.flatMap(guard => (guard.kind === 'runtime' ? [guard.condition] : []));

  /** The checks that failed for the code at this point to run, see `FailedGuard`. */
  public readonly failedChecks = (): CheckCondition[][] =>
    this.#guards.flatMap(guard => (guard.kind === 'failed' ? [guard.conditions] : []));

  /** What is known of the globals at this point. */
  public readonly globals = (): GlobalCondition[] =>
    this.#guards.flatMap(guard => (guard.kind === 'global' ? [guard.condition] : []));
}
