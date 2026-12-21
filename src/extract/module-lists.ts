import type { Node } from 'oxc-parser';

import { childNodes, staticKey, strip } from './ast.ts';
import type { NodeOf } from './ast.ts';
import { isRequire, moduleSpecifier } from './bindings.ts';
import type { KnownObject, RequiredList, Scope } from './scope.ts';
import { collectWrites } from './writes.ts';

/** The package whose one export walks a list as `forEach(list, callback)`. */
const forEachPackage = 'for-each';

/** The names of each file that hold a module once, with its specifier, see `loadedNames`. */
const loadedByFile = new WeakMap<Scope, ReadonlyMap<string, string>>();

/** The lists that a call returns with only the globals that the target has, see `requiredList`. */
const presentLists = new WeakSet<KnownObject>();

export function fileScope(scope: Scope): Scope {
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
 * The value of `module.exports = value`, the one place where the file names `module` or `exports`.
 * A file that names them again could change the value, so it gives none.
 */
export function onlyExport(body: readonly Node[]): Node | undefined {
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
  return mentions === 2 ? value : undefined;
}

/** The strings of `module.exports = ['a', 'b']`, see `onlyExport`. */
export function exportedList(body: readonly Node[]): readonly string[] | undefined {
  const value = onlyExport(body);
  return value === undefined ? undefined : literalStrings(value);
}

/** The module that `require('x')` loads: `x`. */
function requiredSpecifier(value: Node | null, scope: Scope): string | undefined {
  const call = value === null ? undefined : strip(value);
  return call?.type === 'CallExpression' && isRequire(call.callee, scope)
    ? moduleSpecifier(call.arguments[0], scope)
    : undefined;
}

/**
 * The names that a file binds to a module once, with its specifier: `const name = require('x')`,
 * or the default import of `x`.
 */
function loadedNames(body: readonly Node[], scope: Scope): Map<string, string> {
  const names = new Map<string, string>();
  let writes: ReturnType<typeof collectWrites> | undefined;
  for (const statement of body) {
    if (statement.type === 'ImportDeclaration') {
      for (const specifier of statement.specifiers) {
        if (specifier.type === 'ImportDefaultSpecifier') {
          names.set(specifier.local.name, statement.source.value);
        }
      }
    }
    const declarators = statement.type === 'VariableDeclaration' ? statement.declarations : [];
    for (const { id, init } of declarators) {
      const specifier = requiredSpecifier(init, scope);
      if (id.type !== 'Identifier' || specifier === undefined) continue;
      writes ??= collectWrites(body);
      // The value of the declaration is one of the writes of its name.
      const written = writes.get(id.name);
      if (written !== null && (written ?? []).every(value => value === init)) {
        names.set(id.name, specifier);
      }
    }
  }
  return names;
}

/** The module that `name` holds, when the file binds it once and no nearer declaration hides it. */
export function loadedModule(scope: Scope, name: string): string | undefined {
  let current = scope;
  while (current.parent !== undefined) {
    if (current.names.has(name)) return undefined;
    current = current.parent;
  }
  let names = loadedByFile.get(current);
  if (names === undefined) {
    names = loadedNames(current.body ?? [], current);
    loadedByFile.set(current, names);
  }
  return names.get(name);
}

/** The module whose function `node` calls with no arguments: `f()` or `require('x')()`. */
function calledModule(node: NodeOf<'CallExpression'>, scope: Scope): string | undefined {
  const callee = strip(node.callee);
  if (node.arguments.length > 0) return undefined;
  return callee.type === 'Identifier'
    ? loadedModule(scope, callee.name)
    : requiredSpecifier(callee, scope);
}

/**
 * The list that `require('x')` loads, when the module `x` exports a list, see `exportedList`. The
 * list is read like a `const` array of the file. A call of the function that a module exports
 * gives the list that the function keeps, when it keeps only the globals that the target has, see
 * `presentSource`. ponytail: a change of the list by another file that loads it, such as
 * `require('x').push('y')`, is not seen.
 */
export function requiredList(node: Node, scope: Scope): KnownObject | undefined {
  if (node.type !== 'CallExpression') return undefined;
  const required = fileScope(scope).required;
  if (required === undefined) return undefined;
  const loaded = isRequire(node.callee, scope);
  const specifier = loaded ? moduleSpecifier(node.arguments[0], scope) : calledModule(node, scope);
  const list: RequiredList | undefined =
    specifier === undefined ? undefined : required.get(specifier);
  if (list === undefined || (list.present === true) === loaded) return undefined;
  const { strings } = list;
  const known = {
    entries: new Map(strings.map((text, index) => [String(index), text])),
    values: strings,
  };
  if (list.present === true) presentLists.add(known);
  return known;
}

/** Whether a list holds only the names of globals that the target has, see `requiredList`. */
export function isPresentList(list: KnownObject | undefined): boolean {
  return list !== undefined && presentLists.has(list);
}

/** Whether `name` is the function of `for-each`, and no nearer declaration hides it. */
export function isForEach(scope: Scope, name: string): boolean {
  return loadedModule(scope, name) === forEachPackage;
}
