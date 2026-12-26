import type { Node } from 'oxc-parser';

import { isNullish } from './api-guards.ts';
import { childNodes, isTypeOnly, unwrap } from './ast.ts';
import type { NodeOf } from './ast.ts';
import { collectBlockNames, collectLexicalNames, patternNames } from './declarations.ts';
import { isPropertyName } from './local-functions.ts';
import { isExportedLater } from './safe-reads.ts';
import type { Scope } from './scope.ts';
import { isCheckOf } from './undefined-checks.ts';

/** A value and what receives it. `outer` holds the ancestors above `parent`, nearest first. */
export type Consumer = { value: Node; parent: Node; outer: readonly Node[] };

/** Whether the other operand of the `||` or `??` is `null` or `undefined`, so the value of the operator can be nullish. */
export const hasNullishOperand = (parent: Node): boolean =>
  parent.type === 'LogicalExpression' && (isNullish(parent.left) || isNullish(parent.right));

/** Whether `parent` gives `value` on: `(x)`, `x!`, `await x`, `(0, x)`, or `x ?? null`, which stays nullish. */
const givesOn = (parent: Node, value: Node): boolean =>
  unwrap(parent) === value ||
  (parent.type === 'SequenceExpression' && parent.expressions.at(-1) === value) ||
  (parent.type === 'LogicalExpression' && parent.operator !== '&&' && hasNullishOperand(parent));

/** The place that receives the value, above the nodes that give it on. */
export function receiverOf({ value, parent, outer }: Consumer): Consumer {
  let current: Consumer = { value, parent, outer };
  for (let next = outer[0]; next !== undefined; next = current.outer[0]) {
    if (!givesOn(current.parent, current.value)) {
      break;
    }
    current = { value: current.parent, parent: next, outer: current.outer.slice(1) };
  }
  return current;
}

const isPattern = (node: Node): boolean =>
  node.type === 'ObjectPattern' || node.type === 'ArrayPattern';

/** Whether `parent` takes `value` apart: destructuring, a spread into a list or a call, a loop or `yield*`. */
function takesApart({ value, parent, outer }: Consumer): boolean {
  if (parent.type === 'VariableDeclarator') {
    return parent.init === value && isPattern(parent.id);
  }
  if (parent.type === 'AssignmentExpression' || parent.type === 'AssignmentPattern') {
    return parent.right === value && isPattern(parent.left);
  }
  // `{ ...undefined }` is `{}`.
  if (parent.type === 'SpreadElement') {
    return outer[0]?.type !== 'ObjectExpression';
  }
  if (parent.type === 'ForOfStatement') {
    return parent.right === value;
  }
  return parent.type === 'YieldExpression' && parent.delegate;
}

/** Whether `parent` reads a member of `value`, calls it, or takes it where only an object works. */
function needsObject({ value, parent }: Consumer): boolean {
  if (parent.type === 'MemberExpression') {
    return parent.object === value && !parent.optional;
  }
  if (parent.type === 'CallExpression') {
    return parent.callee === value && !parent.optional;
  }
  if (parent.type === 'NewExpression') {
    return parent.callee === value;
  }
  if (parent.type === 'TaggedTemplateExpression') {
    return parent.tag === value;
  }
  if (parent.type === 'ClassDeclaration' || parent.type === 'ClassExpression') {
    return parent.superClass === value;
  }
  return (
    parent.type === 'BinaryExpression' &&
    parent.right === value &&
    (parent.operator === 'in' || parent.operator === 'instanceof')
  );
}

/** Whether JavaScript throws a TypeError when `value` is `undefined` in this place. */
const throwsOnUndefined = (consumer: Consumer): boolean =>
  needsObject(consumer) || takesApart(consumer);

const loops = new Set(['ForStatement', 'ForInStatement', 'ForOfStatement']);

/** The names that `node` declares for the code inside it. */
function namesOf(node: Node): string[] {
  if (node.type === 'BlockStatement' || node.type === 'StaticBlock') {
    return collectLexicalNames(node.body);
  }
  if (node.type === 'SwitchStatement') {
    return collectLexicalNames(node.cases.flatMap(item => item.consequent));
  }
  if (node.type === 'CatchClause') {
    return patternNames(node.param);
  }
  if (loops.has(node.type)) {
    const declaration = 'left' in node ? node.left : (node as NodeOf<'ForStatement'>).init;
    return declaration?.type === 'VariableDeclaration'
      ? declaration.declarations.flatMap(item => patternNames(item.id))
      : [];
  }
  if (node.type === 'ClassExpression') {
    return patternNames(node.id);
  }
  if (
    node.type !== 'FunctionDeclaration' &&
    node.type !== 'FunctionExpression' &&
    node.type !== 'ArrowFunctionExpression'
  ) {
    return [];
  }
  const own = node.type === 'FunctionExpression' ? patternNames(node.id) : [];
  const body = node.body?.type === 'BlockStatement' ? collectBlockNames(node.body.body) : [];
  return [...own, ...node.params.flatMap(param => patternNames(param)), ...body];
}

/** The reads of `name` in `container`, without the parts that declare the name again. */
function referencesIn(container: Node, name: string, id: Node): Consumer[] {
  const references: Consumer[] = [];
  const pending: [Node, readonly Node[]][] = childNodes(container).map(child => [
    child,
    [container],
  ]);
  for (let item = pending.pop(); item !== undefined; item = pending.pop()) {
    const [node, ancestors] = item;
    const [parent, ...outer] = ancestors;
    if (isTypeOnly(node) || namesOf(node).includes(name)) {
      continue;
    }
    if (node.type === 'Identifier' && node.name === name && node !== id && parent !== undefined) {
      if (!isPropertyName(node, parent)) {
        references.push({ value: node, parent, outer });
      }
      continue;
    }
    const above = [node, ...ancestors];
    pending.push(...childNodes(node).map((child): [Node, Node[]] => [child, above]));
  }
  return references;
}

/**
 * Whether a `const` holds the value, a use of its name throws on `undefined`, and nothing in its
 * scope checks the name. The order of the uses and the checks is not read. An exported `const` does
 * not count.
 */
function breaksThroughConst({ value, parent, outer }: Consumer, scope: Scope): boolean {
  const [declaration, container] = outer;
  if (
    parent.type !== 'VariableDeclarator' ||
    parent.init !== value ||
    parent.id.type !== 'Identifier' ||
    declaration?.type !== 'VariableDeclaration' ||
    declaration.kind !== 'const' ||
    container === undefined ||
    container.type === 'ExportNamedDeclaration' ||
    isExportedLater(parent.id.name, outer.at(-1))
  ) {
    return false;
  }
  const references = referencesIn(container, parent.id.name, parent.id).map(item =>
    receiverOf(item),
  );
  return (
    references.some(item => throwsOnUndefined(item)) &&
    !references.some(item => isCheckOf(item, scope))
  );
}

/** Whether the code uses the value of a chain in a way that throws when it is `undefined`. */
export function breaksOnUndefined(consumer: Consumer, scope: Scope): boolean {
  const receiver = receiverOf(consumer);
  return throwsOnUndefined(receiver) || breaksThroughConst(receiver, scope);
}
