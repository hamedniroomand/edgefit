import { readFileSync } from 'node:fs';

import { parseSync } from 'oxc-parser';
import type { Node, Program } from 'oxc-parser';

// `config = { … } satisfies Config` and `as const` are the same object to Next.js and Vercel.
const typeWrappers = new Set(['TSSatisfiesExpression', 'TSAsExpression', 'TSNonNullExpression']);

function unwrap(node: Node | null | undefined): Node | null | undefined {
  return node && typeWrappers.has(node.type)
    ? unwrap((node as { expression: Node }).expression)
    : node;
}

function stringValue(node: Node | null | undefined): string | undefined {
  const value = unwrap(node);
  return value?.type === 'Literal' && typeof value.value === 'string' ? value.value : undefined;
}

/** The `runtime` in `{ runtime: 'nodejs' }`, however the key is spelled. */
function runtimeOfObject(node: Node | null | undefined): string | undefined {
  const object = unwrap(node);
  if (object?.type !== 'ObjectExpression') {
    return undefined;
  }
  for (const property of object.properties) {
    if (property.type !== 'Property') {
      continue;
    }
    const key = property.key;
    const name =
      key.type === 'Identifier' ? key.name : key.type === 'Literal' ? String(key.value) : undefined;
    if (name === 'runtime') {
      return stringValue(property.value);
    }
  }
  return undefined;
}

export const edgeRuntimes = new Set(['edge', 'experimental-edge']);

export interface RouteSettings {
  /** `export const config = { runtime }`, which Next.js and Vercel both read. */
  config?: string;
  /** `export const runtime`, which only Next.js reads. */
  segment?: string;
  /** The file imports from `next`. */
  importsNext: boolean;
}

function readStatement(statement: Program['body'][number], settings: RouteSettings): void {
  if (statement.type === 'ImportDeclaration') {
    settings.importsNext ||= /^next(?:\/|$)/u.test(statement.source.value);
    return;
  }
  if (
    statement.type !== 'ExportNamedDeclaration' ||
    statement.declaration?.type !== 'VariableDeclaration'
  ) {
    return;
  }
  for (const { id, init } of statement.declaration.declarations) {
    if (id.type !== 'Identifier') {
      continue;
    }
    if (id.name === 'runtime') {
      settings.segment = stringValue(init);
    } else if (id.name === 'config') {
      settings.config = runtimeOfObject(init);
    }
  }
}

/** What a route or middleware file says about its runtime. A file that cannot be read says nothing. */
export function readRouteSettings(file: string): RouteSettings {
  const settings: RouteSettings = { importsNext: false };
  try {
    const { program } = parseSync(file, readFileSync(file, 'utf8'), {
      lang: /\.[cm]?ts$/u.test(file) ? 'ts' : 'js',
      sourceType: 'module',
    });
    for (const statement of program.body) {
      readStatement(statement, settings);
    }
  } catch {
    return settings;
  }
  return settings;
}

/**
 * The runtime a Next.js route file picks for itself: `export const runtime = 'nodejs'` or
 * `export const config = { runtime: 'nodejs' }`. `undefined` when it picks none.
 */
export function readRuntimeSetting(file: string): string | undefined {
  const { segment, config } = readRouteSettings(file);
  return segment ?? config;
}
