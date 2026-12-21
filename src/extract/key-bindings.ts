import type { Node } from 'oxc-parser';

import { changedThroughAliases } from './alias-changes.ts';
import { staticKey, strip } from './ast.ts';
import type { FunctionNode, NodeOf } from './ast.ts';
import { collectVarDeclarators } from './declarations.ts';
import { elementsOf, isSettled, keysOf, settle, unionKeys, valueOf } from './known-values.ts';
import { cannotChangeList, iterators, onlyWalked } from './list-uses.ts';
import { isForEach, isPresentList } from './module-lists.ts';
import { bindFilteredList, bindPresentGlobal } from './present-keys.ts';
import { lookupObject } from './scope.ts';
import type { KnownObject, Scope } from './scope.ts';
import { collectWrites } from './writes.ts';
import type { Writes } from './writes.ts';

function functionName(statement: Node): string[] {
  const declaration =
    statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
  return declaration?.type === 'FunctionDeclaration' && declaration.id !== null
    ? [declaration.id.name]
    : [];
}

/**
 * The declarators a block declares in its own scope, with whether each is a `const`. `params`
 * is the parameter list of a function body, where each `var` of the body belongs too.
 */
function declarators(
  statements: readonly Node[],
  params: readonly string[] | undefined,
): (readonly [NodeOf<'VariableDeclarator'>, boolean])[] {
  const lexical = statements.flatMap(statement => {
    const declaration =
      statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
    return declaration?.type === 'VariableDeclaration' && declaration.kind !== 'var'
      ? declaration.declarations.map(
          declarator => [declarator, declaration.kind === 'const'] as const,
        )
      : [];
  });
  if (params === undefined) {
    return lexical;
  }
  // A parameter or a function with the same name holds another value before the `var` line runs.
  const taken = new Set([...params, ...statements.flatMap(statement => functionName(statement))]);
  const hoisted = statements
    .flatMap(statement => collectVarDeclarators(statement))
    .filter(({ id }) => id.type !== 'Identifier' || !taken.has(id.name));
  return [...lexical, ...hoisted.map(declarator => [declarator, false] as const)];
}

/** Remembers what `name` may hold: the value of `init`, and each other value written to it. */
function bindName(
  scope: Scope,
  name: string,
  init: Node,
  others: readonly Node[] | null,
  constant: boolean,
): void {
  const keys = unionKeys([
    keysOf(init, scope),
    ...(others ?? []).map(value => keysOf(value, scope)),
  ]);
  const value = others?.length === 0 ? valueOf(init, scope) : undefined;
  if (keys !== undefined && (others !== null || constant)) {
    scope.keys.set(name, keys);
  }
  if (typeof value === 'object') {
    scope.objects.set(name, value);
  }
}

/** A `const` list that the code only walks is as fixed as an array written in place, see `onlyWalked`. */
function settleWalked(
  statements: readonly Node[],
  declarator: NodeOf<'VariableDeclarator'>,
  scope: Scope,
  constant: boolean,
): void {
  const { id, init } = declarator;
  const list = constant && id.type === 'Identifier' ? scope.objects.get(id.name) : undefined;
  const written = init !== null && strip(init).type === 'ArrayExpression';
  if (list !== undefined && written && onlyWalked(statements, declarator)) settle(list);
}

/**
 * Remembers the names a block declares that can only hold known values, before the block runs,
 * so a function can read a `const` that the file declares after it. A `let` or a `var` counts
 * when each value written to it is known: `if (!console[m]) m = 'log'` adds `log` to `m`.
 * `params` is given for the body of a function or a file, where each `var` of the body belongs.
 */
export function collectKnown(
  statements: readonly Node[],
  scope: Scope,
  params?: readonly string[],
): void {
  let writes: Writes | undefined;
  let aliased: ReadonlySet<string> | undefined;
  for (const [declarator, constant] of declarators(statements, params)) {
    const { id, init } = declarator;
    if (constant && id.type === 'Identifier' && init !== null && scope.names.has(id.name)) {
      bindFilteredList(id.name, init, scope);
    }
    if (
      id.type !== 'Identifier' ||
      init === null ||
      !scope.names.has(id.name) ||
      (keysOf(init, scope) === undefined && typeof valueOf(init, scope) !== 'object')
    ) {
      continue;
    }
    // Only a known value needs the writes, and finding them reads the whole block.
    // ponytail: each nested block with a known value walks its statements again.
    writes ??= collectWrites(statements);
    // A string cannot change, so only an object or an array needs the names that hold it too.
    const changes =
      typeof valueOf(init, scope) === 'object' || strip(init).type === 'ArrayExpression';
    if (changes) aliased ??= changedThroughAliases(statements, scope.names.keys());
    const written = aliased?.has(id.name) === true ? null : writes.get(id.name);
    let others: readonly Node[] | null = null;
    if (written !== null) {
      others = constant ? [] : (written ?? []).filter(value => value !== init);
    }
    bindName(scope, id.name, init, others, constant);
    settleWalked(statements, declarator, scope, constant);
  }
}

/**
 * Whether no code can change `list`: an array written in place, the list that a method gets, or a
 * `const` list that the code only walks.
 */
function isFixedList(list: Node, scope: Scope): boolean {
  const node = strip(list);
  return (
    node.type === 'ArrayExpression' ||
    (node.type === 'Identifier' && isSettled(lookupObject(scope, node.name)))
  );
}

/**
 * `name` holds each string of `list`, and each value that `body` writes to it. `closed` is set
 * when the code that walks the list has no way to change it, see `cannotChangeList`.
 */
function bindElements(
  scope: Scope,
  name: string,
  list: Node,
  body: Node,
  outer: Scope,
  closed: boolean,
): void {
  const elements = elementsOf(list, outer);
  const written = elements === undefined ? null : collectWrites([body]).get(name);
  const keys =
    written === null
      ? undefined
      : unionKeys([elements, ...(written ?? []).map(value => keysOf(value, scope))]);
  if (keys !== undefined) {
    scope.keys.set(name, keys);
    if (closed && written === undefined && isFixedList(list, outer)) settle(keys);
  }
  const value = written === undefined ? valueOf(list, outer) : undefined;
  if (typeof value === 'object' && isPresentList(value)) bindPresentGlobal(scope, name);
}

/** The name of `for (const key of keys)` holds each string of `keys`. */
export function bindLoopKeys(node: NodeOf<'ForOfStatement'>, scope: Scope): void {
  const id = node.left.type === 'VariableDeclaration' ? node.left.declarations[0]?.id : node.left;
  if (id?.type === 'Identifier') {
    bindElements(scope, id.name, node.right, node.body, scope, true);
  }
}

/**
 * The list that a call walks with the function `fn`: `keys` of `keys.forEach(fn)` and the other
 * iterators, or of `forEach(keys, fn)` with the function of the package `for-each`.
 */
function walkedList(fn: FunctionNode, call: Node | undefined, outer: Scope): Node | undefined {
  if (call?.type !== 'CallExpression') return undefined;
  const callee = strip(call.callee);
  const [first, second] = call.arguments;
  if (
    first === fn &&
    callee.type === 'MemberExpression' &&
    iterators.has(staticKey(callee.property, callee.computed) ?? '')
  ) {
    return callee.object;
  }
  const loads = callee.type === 'Identifier' && isForEach(outer, callee.name);
  return loads && second === fn && first?.type !== 'SpreadElement' ? first : undefined;
}

/** The first parameter of `keys.forEach(key => ...)` holds each string of `keys`. */
export function bindCallbackKeys(
  fn: FunctionNode,
  call: Node | undefined,
  scope: Scope,
  outer: Scope,
): void {
  const list = walkedList(fn, call, outer);
  const [first] = fn.params;
  if (list !== undefined && first?.type === 'Identifier' && fn.body !== null) {
    bindElements(scope, first.name, list, fn.body, outer, cannotChangeList(fn));
  }
}

/** A parameter holds each string that the calls of its function pass, and each value its body writes to it. */
export function bindParameterKeys(
  fn: FunctionNode,
  passed: ReadonlyMap<number, readonly string[]> | undefined,
  scope: Scope,
): void {
  const writes = passed === undefined || fn.body === null ? undefined : collectWrites([fn.body]);
  for (const [index, keys] of passed ?? []) {
    const param = fn.params[index];
    const written = param?.type === 'Identifier' ? writes?.get(param.name) : null;
    if (param?.type === 'Identifier' && written !== null) {
      const all = unionKeys([keys, ...(written ?? []).map(value => keysOf(value, scope))]);
      if (all !== undefined) scope.keys.set(param.name, all);
    }
  }
}

/** A parameter holds the list that the one call of its method passes, see `findCallLists`. */
export function bindParameterLists(
  fn: FunctionNode,
  lists: ReadonlyMap<number, KnownObject> | undefined,
  scope: Scope,
): void {
  for (const [index, list] of lists ?? []) {
    const param = fn.params[index];
    if (param?.type === 'Identifier') scope.objects.set(param.name, list);
  }
}
