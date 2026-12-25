import type { Node } from 'oxc-parser';

import { aliasedSpecifier } from '@/data/builtins.ts';

import { childNodes } from './ast.ts';

const moduleSources = new Set([
  'ImportDeclaration',
  'ExportNamedDeclaration',
  'ExportAllDeclaration',
  'ImportExpression',
]);

/** The literal that names the module which `node` loads, when it loads one. */
function loadedBy(node: Node): Node | null | undefined {
  if (moduleSources.has(node.type) && 'source' in node) {
    return node.source as Node | null;
  }
  if (node.type === 'TSExternalModuleReference') {
    return node.expression;
  }
  const required =
    node.type === 'CallExpression' &&
    node.callee.type === 'Identifier' &&
    /^(?:__)?require$/u.test(node.callee.name);
  return required ? (node.arguments[0] as Node | undefined) : undefined;
}

/**
 * Marks each load of a runtime module that an alias replaces, as in `ModuleGraph`, so the name is
 * not read as the module of the runtime.
 */
export function markAliased(program: Node, aliased: ReadonlySet<string>): void {
  const pending = [program];
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    const source = loadedBy(node);
    if (
      source?.type === 'Literal' &&
      typeof source.value === 'string' &&
      aliased.has(source.value)
    ) {
      source.value = aliasedSpecifier(source.value);
    }
    for (const child of childNodes(node)) {
      pending.push(child);
    }
  }
}
