import { builtinModules } from 'node:module';

/** Built-ins that can only be imported with the `node:` prefix. */
const prefixOnly = new Set(['sea', 'sqlite', 'test', 'test/reporters']);

const unprefixed = new Set(builtinModules.filter(name => !name.startsWith('node:')));

/**
 * Returns the built-in module name without the `node:` prefix, or `undefined`
 * when the specifier is not a Node built-in.
 */
export function builtinName(specifier: string): string | undefined {
  // A module of workerd with a call that fails in global scope. It keeps its prefix.
  if (specifier === 'cloudflare:sockets') {
    return specifier;
  }
  if (specifier.startsWith('node:')) {
    const name = specifier.slice('node:'.length);
    return unprefixed.has(name) || prefixOnly.has(name) ? name : undefined;
  }
  return unprefixed.has(specifier) ? specifier : undefined;
}

const aliasMark = '\0alias';

/**
 * A specifier that an alias of the bundler config replaces, as the graph and the extractor hold it.
 * The name of a runtime module gets a mark, so it is not read as that module.
 */
export function aliasedSpecifier(specifier: string): string {
  const runtime = builtinName(specifier) !== undefined || schemeOf(specifier) !== undefined;
  return runtime ? `${specifier}${aliasMark}` : specifier;
}

/** The specifier as the source writes it, without the mark of `aliasedSpecifier`. */
export function writtenSpecifier(specifier: string): string {
  return specifier.endsWith(aliasMark) ? specifier.slice(0, -aliasMark.length) : specifier;
}

/** The modules that only one runtime has: `bun` with `bun:*`, and `cloudflare:*`. */
export type RuntimeScheme = 'bun' | 'cloudflare';

export function schemeOf(specifier: string): RuntimeScheme | undefined {
  if (specifier.startsWith('cloudflare:')) {
    return 'cloudflare';
  }
  return specifier === 'bun' || specifier.startsWith('bun:') ? 'bun' : undefined;
}

/** A leaf such as `(string)` or `(dynamic)`: it names a way of calling the API, not a member. */
export function isSyntheticLeaf(path: readonly string[]): boolean {
  return path.at(-1)?.startsWith('(') === true;
}

export function displayApi(module: string, path: readonly string[]): string {
  if (module === '*globals*') {
    // A call shown as `Function(string)`, not `Function.(string)`.
    return isSyntheticLeaf(path) ? `${path.slice(0, -1).join('.')}${path.at(-1)}` : path.join('.');
  }
  const members = path[0] === 'default' ? path.slice(1) : path;
  return [module.includes(':') ? module : `node:${module}`, ...members].join('.');
}
