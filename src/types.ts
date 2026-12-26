/** `web` holds Web API results from data not yet proven precise, so it defaults to a warning. */
export type Category = 'unsupported' | 'mocked' | 'mismatch' | 'web' | 'unknown';

export type Level = 'error' | 'warning' | 'off';

export type TargetKey = 'workerd' | 'bun' | 'deno' | 'deno-deploy' | 'netlify-edge' | 'vercel-edge';

/** A runtime code can check for. A target runs on one or more: Netlify Edge is `deno` and `netlify`. */
export type Runtime = 'workerd' | 'bun' | 'deno' | 'netlify' | 'vercel-edge';

/** Code that only runs when the runtime is (`present`) or is not (`!present`) `runtime`. */
export interface RuntimeCondition {
  runtime: Runtime;
  present: boolean;
}

/** Code that only runs when the global `name` is (`present`) or is not (`!present`) there. */
export type GlobalCondition = {
  name: string;
  present: boolean;
};

/**
 * One fact of a check: the runtime is or is not `runtime`, the global `name` is or is not there, or
 * the API `ref` exists or does not.
 */
export type CheckCondition =
  | { kind: 'runtime'; runtime: Runtime; present: boolean }
  | { kind: 'global'; name: string; present: boolean }
  | { kind: 'api'; ref: ApiRef; present: boolean };

/** A reference to a runtime API, such as `fs.watch` or the `process.binding` global. */
export interface ApiRef {
  /** The built-in module without the `node:` prefix (`fs`, `fs/promises`), or `*globals*` for globals. */
  module: string;
  /** Member path below the module, e.g. `['promises', 'watch']`. Empty for the module itself. */
  path: string[];
  /**
   * Set on a `process` reference that came from the global, not from importing `node:process`.
   * Most runtimes expose both the same way. Vercel's Edge runtime has only the global.
   */
  global?: true;
}

export interface Location {
  /** Path relative to the project root, with forward slashes. */
  file: string;
  line: number;
  column: number;
}

export interface PackageInfo {
  name: string;
  version: string | undefined;
}

/** An option key that a call passes, with its value when the value is a literal. */
export type PassedKey = { key: string; value?: boolean | number | string };

/**
 * When a call runs: with the module, at a top-level `await`, when some code calls the function
 * around it, or surely in a request, in a module that only a function loads.
 */
export type StartupCall = 'load' | 'await' | 'function' | 'request';

export interface Usage {
  /**
   * `mocked` marks a polyfill the build injected in place of the API, found through sourcemaps.
   * `file` marks a read of a file that the package ships, such as `fs.readFileSync(__dirname + '/x')`.
   * `module` is a load of a module that only some runtimes have, such as `bun:sqlite`.
   * `url` is a load of a module from a URL.
   */
  kind: 'api' | 'dynamic' | 'mocked' | 'native' | 'file' | 'module' | 'url';
  /** Set for a `module` or `url` load that `import()` makes, so it fails only when it runs. */
  onDemand?: true;
  /** The API used. For dynamic usages this is the closest API edgefit could see, if any. */
  api: ApiRef | undefined;
  /** Human-readable name of what was used, e.g. `node:fs.watch` or `require(<expression>)`. */
  display: string;
  /** For dynamic and mocked usages: why the API could not be determined statically, or what replaced it. */
  reason?: string;
  location: Location;
  /** Set for a dynamic usage that is an export of a name bound to the API. */
  exported?: true;
  /** Set for a `require()` or `import()` of a name that the user of the function gives, such as a parameter. */
  supplied?: true;
  /** Set when a `try` with a `catch` that does not throw again stops the error of this use, and no check guards it. */
  caught?: true;
  /**
   * Set when the code runs only after a load of this API's module, in a `try` whose `catch` stops
   * the error of a missing module. It guards the use only on a target that lacks the whole module.
   */
  afterLoad?: true;
  /** The exports of the checked package that reach this usage, when only some of them do. Set with `byExport`. */
  exports?: string[];
  /** Set when the code only runs if the API exists, for example inside `if (x.y)`. */
  guarded?: true;
  /** Set for a load that fails the target's build, so nothing around it guards it. */
  breaksBuild?: true;
  /**
   * Set for a read of a global that only a read at load fails (`loadOnly` in the data), when the
   * read runs as the module loads: no function, branch, loop body, `try` or `switch` case sits
   * around it.
   */
  atLoad?: true;
  /** Set for a call that runs in global scope, of an API that fails there. */
  globalScope?: true;
  /** A call that works only while the module loads, and when it runs. */
  startupCall?: StartupCall;
  /**
   * Set for a record that exists only for such a call, such as the call of a name that is recorded
   * at its import. It says nothing about support.
   */
  onlyGlobalScope?: true;
  /** Set for a read of such a global when the code names it on its own, such as `document`, not as a member of `globalThis`. */
  bare?: true;
  /**
   * Set for a `bare` read of `Deno` or `Bun` when the file deals with a missing one in a way that
   * edgefit may not follow: a line, also in a function, sets the global, or keeps a check of it.
   */
  handledByFile?: true;
  /**
   * Set for code that the bundler wrote, such as Turbopack's module for a Node.js built-in. A
   * sourcemap can give it the file of the code before it, so edgefit does not map it through a
   * sourcemap.
   */
  generated?: true;
  /** Set when the code sits behind runtime checks, such as `typeof Deno !== 'undefined'`. All must hold. */
  runtimes?: RuntimeCondition[];
  /**
   * Set for a use behind a `?.` after this global, as in `return globalThis.document?.querySelector('a')`,
   * when the value goes on and the code does nothing with it that throws on `undefined`. On a target
   * that lacks the global, the use does not run.
   */
  undefinedWithout?: string;
  /** Set when the code sits behind checks for a global, such as `if (!globalThis.FileList) throw`. All must hold. */
  globals?: GlobalCondition[];
  /**
   * Set when the code sits in the `else` of checks that each need all of their conditions, such as
   * `typeof process == 'object' && typeof process.versions.node == 'string'`. On a target where
   * every condition of one of them holds, the code never runs.
   */
  failedChecks?: CheckCondition[][];
  /** Set when the code sits behind a test of an option that its function gets, such as `if (options.http2)`. All must hold. */
  options?: string[];
  /**
   * Set when the code runs only after a call of these APIs returned, in a `try` whose `catch` stops
   * the error. On a target where one of them throws, the code never runs.
   */
  afterCalls?: ApiRef[];
  /**
   * Set when the value is stored in these globals only if each is missing, as in
   * `a ??= { x: (b ??= m) }`. On a target that has any one of them, the store never runs.
   */
  polyfills?: ApiRef[];
  /** Set for a call of the API: the keys of its object arguments that are known. */
  passedKeys?: PassedKey[];
  /**
   * Set for the call of a name that is recorded at its import. The usage counts only for an API
   * whose data names the options that fail. The usage at the import counts for the rest.
   */
  onlyForOptions?: true;
}

/** How to get rid of a finding: swap a package, change a setting, or change code or config. */
export interface Suggestion {
  kind: 'replace' | 'setting' | 'change';
  /** One sentence telling the user what to do. */
  text: string;
  /** For `replace`: the package to use instead. */
  package?: string;
  /**
   * For `setting`: the exact key and value, such as `compatibility_date` and `2025-09-15`. With
   * settings from `cloudflare.config.ts`, the key is as in that file: `compatibilityDate`.
   * With `remove`, the value is to be taken out of the setting, as `no_nodejs_compat` is.
   */
  setting?: { name: string; value: string; remove?: true };
  target: TargetKey;
  /** Where the fix is documented or verified. */
  source: string;
}

export interface Finding {
  category: Category;
  level: Exclude<Level, 'off'>;
  api: string;
  target: TargetKey;
  /** A full sentence, including the API. */
  message: string;
  /** What is wrong, without repeating the API. */
  detail: string;
  /** Owning package, or `undefined` for the project's own code. */
  package: PackageInfo | undefined;
  location: Location;
  /** Additional locations of the same API in the same package. */
  otherLocations: Location[];
  /** Import chain from the entry to the module, as display names. */
  chain: string[];
  /** Link to the curated source behind this result, when there is one. */
  source?: string;
  /** What to do about it, when edgefit knows. Never set on guarded findings. */
  suggestion?: Suggestion;
  /** The exports of the checked package that reach this finding, when only some of them do. Set with `byExport`. */
  exports?: string[];
  /**
   * Set for a warning about a use behind a `?.` after a global that the target lacks: the use does
   * not run, and the expression gives `undefined`.
   */
  givesUndefined?: true;
  /** Set when the code only runs if the API exists, or on another runtime. Guarded findings never fail a check. */
  guarded?: true;
  /** Set on a guarded finding in code that runs only when the project sets these options of the package's API. */
  options?: string[];
  /** Set on a guarded finding that edgefit's data says is not reached on the target, with why. */
  unreached?: { reason: string; source: string };
  /**
   * Set on a warning in code that edgefit's data says runs only in some cases, with the case in
   * `when`. `detail` and `message` name it too.
   */
  condition?: { when: string; reason: string; source: string };
  /**
   * Set when the code is in build output and edgefit gives it no file of the project, such as the
   * code a bundler adds around your modules. It has no owner, and is not your code.
   */
  buildOutput?: true;
}

export interface IgnoreRule {
  /** Package name. Use `.` for the project's own code. */
  package?: string;
  /** API as shown in reports, e.g. `node:fs.watch`. A trailing `*` matches a prefix. */
  api?: string;
  reason?: string;
}

export interface WorkerdOptions {
  /** Defaults to the value in the wrangler config, then to the compatibility data's own settings. */
  compatibilityDate?: string;
  compatibilityFlags?: string[];
  /**
   * Path to a wrangler config. When omitted, `cloudflare.config.ts` or a wrangler config next to
   * the project root is used. `false` reads neither.
   */
  wranglerConfig?: string | false;
  /**
   * The wrangler environment to check, as `--env` of wrangler, or the mode of
   * `cloudflare.config.ts`. The top level or the default mode when omitted.
   */
  environment?: string;
}

export interface BunOptions {
  /** The Bun version to check for. Defaults to `packageManager: "bun@x"` or `.bun-version`. */
  version?: string;
}

export interface DenoOptions {
  /** Path to a `deno.json` or `deno.jsonc` for the import map. Found next to the project root when omitted. */
  configFile?: string | false;
}

export interface NetlifyOptions {
  /** Path to a `netlify.toml`. Found next to the project root when omitted. */
  configFile?: string | false;
}

export interface EnvOptions {
  /** What `process.env.NODE_ENV` is replaced with. Default `production`. */
  NODE_ENV?: string;
}

export interface EdgefitConfig {
  targets?: TargetKey[];
  /** One entry, or several. Globs are allowed. Applies to every target. */
  entry?: string | string[];
  workerd?: WorkerdOptions;
  bun?: BunOptions;
  /** Used by both the `deno` and `deno-deploy` targets. */
  deno?: DenoOptions;
  /** Used by the `netlify-edge` target. */
  netlify?: NetlifyOptions;
  ignore?: IgnoreRule[];
  levels?: Partial<Record<Category, Level>>;
  /** Extra export conditions to resolve with, before the target's own. */
  conditions?: string[];
  /** Variables a bundler replaces with a constant. Code a constant removes is not checked. */
  env?: EnvOptions;
}
