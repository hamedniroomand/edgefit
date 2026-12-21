import type { Node } from 'oxc-parser';

import { childNodes, staticKey, strip } from './ast.ts';
import type { NodeOf } from './ast.ts';
import { exportedList, loadedModule, onlyExport } from './module-lists.ts';
import { globalAliases, isGlobalRoot } from './refs.ts';
import { lookup } from './scope.ts';
import type { Scope } from './scope.ts';

/** The one statement of a block, or the statement itself. */
function single(statement: Node): Node | undefined {
  if (statement.type !== 'BlockStatement') return statement;
  const [only] = statement.body;
  return statement.body.length === 1 ? only : undefined;
}

/** The name of an identifier, through wrappers. */
function nameOf(node: Node | null | undefined): string | undefined {
  const value = node === null || node === undefined ? undefined : strip(node);
  return value?.type === 'Identifier' ? value.name : undefined;
}

/** `object.key`, with the name of `object`. */
function memberOf(node: Node | null | undefined, key: string): string | undefined {
  const value = node === null || node === undefined ? undefined : strip(node);
  return value?.type === 'MemberExpression' && staticKey(value.property, value.computed) === key
    ? nameOf(value.object)
    : undefined;
}

/** The name that a declaration of one name with the value `test` declares. */
function declared(statement: Node | undefined, test: (value: Node) => boolean): string | undefined {
  if (statement?.type !== 'VariableDeclaration' || statement.declarations.length !== 1) {
    return undefined;
  }
  const [{ id, init }] = statement.declarations as [NodeOf<'VariableDeclarator'>];
  return id.type === 'Identifier' && init !== null && test(strip(init)) ? id.name : undefined;
}

/** `list[i]` */
function isElement(node: Node, list: string, index: string): boolean {
  const value = strip(node);
  return (
    value.type === 'MemberExpression' &&
    value.computed &&
    nameOf(value.object) === list &&
    nameOf(value.property) === index
  );
}

/** `i++`, `++i` or `i += 1` */
function isStep(node: Node | null, index: string): boolean {
  if (node?.type === 'UpdateExpression') {
    return node.operator === '++' && nameOf(node.argument) === index;
  }
  const step = node?.type === 'AssignmentExpression' ? strip(node.right) : undefined;
  return (
    node?.type === 'AssignmentExpression' &&
    node.operator === '+=' &&
    nameOf(node.left) === index &&
    step?.type === 'Literal' &&
    step.value === 1
  );
}

/** Whether `name` is the global object: `globalThis`, or a name that holds it. */
function isGlobalObject(name: string, scope: Scope): boolean {
  const binding = lookup(scope, name);
  return binding === undefined
    ? globalAliases.has(name)
    : typeof binding === 'object' && binding !== null && isGlobalRoot(binding.ref);
}

/** `typeof g[list[i]] === 'function'`, with the name of `g`. */
function testedObject(test: Node, list: string, index: string): string | undefined {
  const node = strip(test);
  if (node.type !== 'BinaryExpression' || !['===', '=='].includes(node.operator)) return undefined;
  const type = strip(node.left);
  const text = strip(node.right);
  const read =
    type.type === 'UnaryExpression' && type.operator === 'typeof'
      ? strip(type.argument)
      : undefined;
  return text.type === 'Literal' &&
    text.value === 'function' &&
    read?.type === 'MemberExpression' &&
    read.computed &&
    isElement(read.property, list, index)
    ? nameOf(read.object)
    : undefined;
}

/** `out[out.length] = value` */
function isAppend(node: Node, out: string): Node | undefined {
  if (node.type !== 'AssignmentExpression' || node.operator !== '=') return undefined;
  const left = strip(node.left);
  return left.type === 'MemberExpression' &&
    left.computed &&
    nameOf(left.object) === out &&
    memberOf(left.property, 'length') === out
    ? node.right
    : undefined;
}

/** `out.push(value)` */
function isPush(node: Node, out: string): Node | undefined {
  if (node.type !== 'CallExpression' || node.arguments.length !== 1) return undefined;
  const [value] = node.arguments;
  return memberOf(node.callee, 'push') === out && value?.type !== 'SpreadElement'
    ? value
    : undefined;
}

/** `out[out.length] = list[i]` or `out.push(list[i])`. */
function isKept(statement: Node | undefined, out: string, list: string, index: string): boolean {
  const node = statement?.type === 'ExpressionStatement' ? strip(statement.expression) : undefined;
  const value = node === undefined ? undefined : (isAppend(node, out) ?? isPush(node, out));
  return value !== undefined && isElement(value, list, index);
}

/** `for (var i = 0; i < list.length; i++)`, with the names of `i` and `list`. */
function indexLoop(loop: NodeOf<'ForStatement'>): { index: string; list: string } | undefined {
  const init = loop.init?.type === 'VariableDeclaration' ? loop.init : undefined;
  const index = declared(init, value => value.type === 'Literal' && value.value === 0);
  const test = loop.test === null ? undefined : strip(loop.test);
  const list =
    test?.type === 'BinaryExpression' && test.operator === '<' && nameOf(test.left) === index
      ? memberOf(test.right, 'length')
      : undefined;
  return index === undefined || list === undefined || !isStep(loop.update, index)
    ? undefined
    : { index, list };
}

/**
 * The loop of a presence filter over `list`, and the name of the global object that it tests:
 * `for (var i = 0; i < list.length; i++) if (typeof g[list[i]] === 'function') out.push(list[i])`.
 */
function filterLoop(
  loop: Node | undefined,
  out: string,
): { list: string; object: string } | undefined {
  const header = loop?.type === 'ForStatement' ? indexLoop(loop) : undefined;
  const check = loop?.type === 'ForStatement' ? single(loop.body) : undefined;
  if (header === undefined || check?.type !== 'IfStatement' || check.alternate !== null) {
    return undefined;
  }
  const { index, list } = header;
  const object = testedObject(check.test, list, index);
  const names = new Set([out, index, list, object]);
  return object !== undefined &&
    names.size === 4 &&
    isKept(single(check.consequent), out, list, index)
    ? { list, object }
    : undefined;
}

/** How many times the file names `name`. */
function mentions(body: readonly Node[], name: string): number {
  let count = 0;
  const pending = [...body];
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    if (node.type === 'Identifier' && node.name === name) count += 1;
    for (const child of childNodes(node)) pending.push(child);
  }
  return count;
}

/** `var out = []`, the filter loop, and `return out`. */
function filterBody(statements: readonly Node[]): { list: string; object: string } | undefined {
  const [start, loop, end] = statements;
  const out = declared(
    start,
    init => init.type === 'ArrayExpression' && init.elements.length === 0,
  );
  return out !== undefined &&
    statements.length === 3 &&
    end?.type === 'ReturnStatement' &&
    nameOf(end.argument) === out
    ? filterLoop(loop, out)
    : undefined;
}

/**
 * The module of the list that `module.exports = function () { ... }` filters by presence, as the
 * package `available-typed-arrays` does: the function keeps each name of the list that is a
 * function on the global object, and returns them. `scope` is the scope of the file, after the walk.
 */
export function presentSource(body: readonly Node[], scope: Scope): string | undefined {
  const value = onlyExport(body);
  const fn = value === undefined ? undefined : strip(value);
  if (fn?.type !== 'FunctionExpression' || fn.params.length > 0 || fn.async || fn.generator) {
    return undefined;
  }
  const filter = filterBody(fn.body?.body ?? []);
  // The name of the function can hide a name of the file inside it.
  if (filter === undefined || [filter.list, filter.object].includes(fn.id?.name ?? '')) {
    return undefined;
  }
  // The list is named where it is loaded and three times in the loop, so no other code changes it.
  return isGlobalObject(filter.object, scope) && mentions(body, filter.list) === 4
    ? loadedModule(scope, filter.list)
    : undefined;
}

/** What a file exports for others to read as a list, see `exportedList` and `presentSource`. */
export function exportedLists(
  body: readonly Node[],
  scope: Scope,
): { exportedList?: readonly string[]; presentFrom?: string } {
  return { exportedList: exportedList(body), presentFrom: presentSource(body, scope) };
}
