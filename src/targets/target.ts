import type { Plugin } from 'esbuild';

import type { RuntimeScheme } from '@/data/builtins.ts';
import type { LookupResult } from '@/data/dump.ts';
import type { AliasOptions } from '@/resolve/alias.ts';
import type { EntryDetection } from '@/targets/entries.ts';
import type { ApiRef, Runtime, TargetKey } from '@/types.ts';

export interface TargetInfo {
  key: TargetKey;
  platform: string;
  /** Export conditions packages are resolved with. */
  conditions: readonly string[];
  /** Where the compatibility data comes from and which version it describes. */
  data: string;
  /** The runtime settings results were computed for, and where they came from. */
  settings: string;
  notes: readonly string[];
}

export interface Target {
  readonly info: TargetInfo;
  /** Every runtime the target is at once, for code behind a runtime check: Netlify Edge is Deno and Netlify. */
  readonly runtimes: readonly Runtime[];
  /** The modules of its own that the runtime provides, such as `cloudflare:*` on workerd. */
  readonly runtimeSchemes: readonly RuntimeScheme[];
  /**
   * The platform's bundler was seen to fail on a load it cannot resolve, even in code that never
   * runs. A runtime check does not protect such a load.
   */
  readonly failsBuildOnMissing?: boolean | undefined;
  /**
   * The error of the runtime for a module from a URL, which it was seen not to load. Left out, the
   * runtime loads one, or that is not known.
   */
  readonly urlImportError?: string | undefined;
  /** How packages are resolved: `browser` applies `browser` fields, `node` does not. */
  readonly resolvePlatform: 'browser' | 'node';
  /** esbuild plugins for specifiers only this target understands, such as Deno's `npm:`. */
  readonly resolvePlugins?: readonly Plugin[];
  /** What `resolvePlugins` has to say after the module graph was resolved, or why it failed. */
  readonly resolveReport?: {
    notes: () => string[];
    explain: (error: unknown) => unknown;
  };
  /** What the platform's build replaces `process.env.NODE_ENV` with, or `undefined` when it sets none. */
  readonly nodeEnv: string | undefined;
  /** Where `nodeEnv` comes from when the project's bundler config sets it. */
  readonly nodeEnvFrom?: string | undefined;
  /** The `alias` of the project's bundler config. Left out, imports are resolved as written. */
  readonly alias?: AliasOptions | undefined;
  /** The `define` of the project's bundler config: the text that replaces each name. */
  readonly define?: Readonly<Record<string, string>> | undefined;
  /** Where the target finds entries without `--entry`, and where it looked. */
  readonly entries: EntryDetection;
  /**
   * The platform's build replaces a Node.js module it lacks with a stand-in that only throws when
   * something from it is used, so importing one is harmless. Then a use is what fails, not the import.
   */
  readonly lazyNodeImports?: boolean | undefined;
  /**
   * Whether the deployed code can read the other files of its packages, such as a `.css` file next
   * to the code. Left out, it can. A platform that deploys only the code of the bundle cannot.
   */
  readonly hasPackageFiles?: boolean | undefined;
  /** Whether the target loads a native addon (a `.node` file). Left out, it does not. */
  readonly loadsNativeAddons?: boolean | undefined;
  /** Global names worth tracking because something at or below them is not fully supported. */
  readonly globals: ReadonlySet<string>;
  /** The globals with an API that fails by the place of its call. Left out, the target has no such API. */
  readonly globalScopeGlobals?: ReadonlySet<string>;
  /** Whether the target's data names this global, as opposed to a name nothing defines. */
  hasGlobal: (name: string) => boolean;
  lookup: (api: ApiRef) => LookupResult;
  /**
   * Whether a dynamic read of this API can reach a problem. An API that fails only for some
   * options does not count: a read shows no option, as a call whose options are unknown.
   */
  hasProblemsBelow: (api: ApiRef) => boolean;
}
