import type { Node } from 'oxc-parser';

import { childNodes, staticKey, strip } from './ast.ts';
import type { NodeOf } from './ast.ts';
import { isPropertyName } from './local-functions.ts';

/** Array methods whose callback gets each element as its first argument. */
export const iterators = new Set([
  'every',
  'filter',
  'find',
  'findIndex',
  'flatMap',
  'forEach',
  'map',
  'some',
]);

/** Whether a function has the name `arguments` anywhere: it can reach every argument that the call gave it. */
export function usesArguments(fn: Node): boolean {
  const pending = [fn];
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    if (node.type === 'Identifier' && node.name === 'arguments') return true;
    for (const child of childNodes(node)) pending.push(child);
  }
  return false;
}

/**
 * Whether the callback of an iterator cannot change the array that it walks. The array is the third
 * argument of the callback, so a third parameter, a rest parameter or `arguments` can reach it.
 */
export function cannotChangeList(callback: Node | undefined): boolean {
  const fn = callback === undefined ? undefined : strip(callback);
  const plain = fn?.type === 'ArrowFunctionExpression' || fn?.type === 'FunctionExpression';
  return (
    plain &&
    fn.params.length <= 2 &&
    !fn.params.some(param => param.type === 'RestElement') &&
    !usesArguments(fn)
  );
}

/** Whether the name walks its list: `list.forEach(…)` with a callback that cannot change it. */
function iterates(node: Node, parent: Node | undefined, grand: Node | undefined): boolean {
  return (
    parent?.type === 'MemberExpression' &&
    parent.object === node &&
    iterators.has(staticKey(parent.property, parent.computed) ?? '') &&
    grand?.type === 'CallExpression' &&
    strip(grand.callee) === parent &&
    cannotChangeList(grand.arguments[0])
  );
}

/**
 * Whether the code only walks the list that `name` holds: `list.forEach(…)`, `list.map(…)` and the
 * other iterators of `iterators`, or `for (const item of list)`. Any other use of the name is not
 * read: it can change the list or give it to other code. `own` is the name that declares the list.
 */
export function onlyIterated(body: Node | null | undefined, name: string, own?: Node): boolean {
  const pending: [Node, Node | undefined, Node | undefined][] =
    body === null || body === undefined ? [] : [[body, undefined, undefined]];
  for (let item = pending.pop(); item !== undefined; item = pending.pop()) {
    const [node, parent, grand] = item;
    if (
      node !== own &&
      node.type === 'Identifier' &&
      node.name === name &&
      !isPropertyName(node, parent)
    ) {
      const loops = parent?.type === 'ForOfStatement' && parent.right === node;
      if (!loops && !iterates(node, parent, grand)) return false;
    }
    for (const child of childNodes(node)) pending.push([child, node, parent]);
  }
  return true;
}

/**
 * Whether no code can change the list of a `const` that a block declares: the block does not export
 * it, and each other use of its name only walks it, see `onlyIterated`.
 */
export function onlyWalked(
  statements: readonly Node[],
  declarator: NodeOf<'VariableDeclarator'>,
): boolean {
  const { id } = declarator;
  if (id.type !== 'Identifier') return false;
  return statements.every(
    statement =>
      !(
        statement.type === 'ExportNamedDeclaration' &&
        statement.declaration?.type === 'VariableDeclaration' &&
        statement.declaration.declarations.includes(declarator)
      ) && onlyIterated(statement, id.name, id),
  );
}
