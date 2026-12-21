import type { Node } from 'oxc-parser';

import { childNodes, staticKey, strip } from './ast.ts';
import { isRequire, moduleSpecifier } from './bindings.ts';
import type { KnownObject, Scope } from './scope.ts';
import { collectWrites } from './writes.ts';

/** The package whose one export walks a list as `forEach(list, callback)`. */
const forEachPackage = 'for-each';

/** The names of each file that hold the function of `for-each`, see `forEachNames`. */
const forEachByFile = new WeakMap<Scope, ReadonlySet<string>>();

function fileScope(scope: Scope): Scope {
  let root = scope;
  while (root.parent !== undefined) root = root.parent;
  return root;
}

function isModuleObject(node: Node): boolean {
  return (
    node.type === 'MemberExpression' &&
    node.object.type === 'Identifier' &&
    node.object.name === 'module' &&
    staticKey(node.property, node.computed) === 'exports'
  );
}

/** The strings of an array of string literals, or `undefined` for any other value. */
function literalStrings(node: Node): string[] | undefined {
  const value = strip(node);
  if (value.type !== 'ArrayExpression') return undefined;
  const strings = value.elements.map(element =>
    element?.type === 'Literal' && typeof element.value === 'string' ? element.value : undefined,
  );
  return strings.every(text => text !== undefined) ? strings : undefined;
}

/**
 * The strings of `module.exports = ['a', 'b']`, the one place where the file names `module` or
 * `exports`. A file that names them again could change the list, so it gives none.
 */
export function exportedList(body: readonly Node[]): readonly string[] | undefined {
  const writes = body.flatMap(statement => {
    const expression = statement.type === 'ExpressionStatement' ? statement.expression : undefined;
    return expression?.type === 'AssignmentExpression' &&
      expression.operator === '=' &&
      isModuleObject(expression.left)
      ? [expression.right]
      : [];
  });
  const [value] = writes;
  if (writes.length !== 1 || value === undefined) return undefined;
  let mentions = 0;
  const pending = [...body];
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    if (node.type === 'Identifier' && (node.name === 'module' || node.name === 'exports')) {
      mentions += 1;
    }
    for (const child of childNodes(node)) pending.push(child);
  }
  // The write itself names both: `module`, and `exports` as the member.
  return mentions === 2 ? literalStrings(value) : undefined;
}

/** Whether a value is `require('for-each')`. */
function loadsForEach(init: Node | null, scope: Scope): boolean {
  const call = init === null ? undefined : strip(init);
  return (
    call?.type === 'CallExpression' &&
    isRequire(call.callee, scope) &&
    moduleSpecifier(call.arguments[0], scope) === forEachPackage
  );
}

/** The names that a file binds to `for-each` once: `const forEach = require('for-each')` or an import. */
function forEachNames(body: readonly Node[], scope: Scope): Set<string> {
  const names = new Set<string>();
  let writes: ReturnType<typeof collectWrites> | undefined;
  for (const statement of body) {
    if (statement.type === 'ImportDeclaration' && statement.source.value === forEachPackage) {
      for (const specifier of statement.specifiers) {
        if (specifier.type === 'ImportDefaultSpecifier') names.add(specifier.local.name);
      }
    }
    const declarators = statement.type === 'VariableDeclaration' ? statement.declarations : [];
    for (const { id, init } of declarators) {
      if (id.type !== 'Identifier' || !loadsForEach(init, scope)) continue;
      writes ??= collectWrites(body);
      // The value of the declaration is one of the writes of its name.
      const written = writes.get(id.name);
      if (written !== null && (written ?? []).every(value => value === init)) names.add(id.name);
    }
  }
  return names;
}

/**
 * The list that `require('x')` loads, when the module `x` exports a list, see `exportedList`. The
 * list is read like a `const` array of the file. ponytail: a change of the list by another file that
 * loads it, such as `require('x').push('y')`, is not seen.
 */
export function requiredList(node: Node, scope: Scope): KnownObject | undefined {
  if (node.type !== 'CallExpression' || !isRequire(node.callee, scope)) return undefined;
  const specifier = moduleSpecifier(node.arguments[0], scope);
  const list = specifier === undefined ? undefined : fileScope(scope).required?.get(specifier);
  return list === undefined
    ? undefined
    : { entries: new Map(list.map((text, index) => [String(index), text])), values: list };
}

/** Whether `name` is the function of `for-each`, and no nearer declaration hides it. */
export function isForEach(scope: Scope, name: string): boolean {
  let current = scope;
  while (current.parent !== undefined) {
    if (current.names.has(name)) return false;
    current = current.parent;
  }
  let names = forEachByFile.get(current);
  if (names === undefined) {
    names = forEachNames(current.body ?? [], current);
    forEachByFile.set(current, names);
  }
  return names.has(name);
}
