/**
 * The calls that build a function from code in a string: of the `Function` constructor itself, and
 * of the constructor that a function has, such as `(async () => {}).constructor`.
 */
import type { Node } from 'oxc-parser';

import { isFunction, staticKey, strip } from './ast.ts';
import type { NodeOf } from './ast.ts';
import type { BindingContext } from './bindings.ts';
import { heldCheck } from './checks.ts';
import { isGlobal } from './runtimes.ts';
import { lookupCheck } from './scope.ts';

/**
 * `global` is `Function`, written where it is called. `held` is `Function` in a name. `own` is the
 * constructor of a function that is written there.
 */
export type Constructor = 'global' | 'held' | 'own';

/** A call of a constructor, and the values that it gets. `code` is `undefined` for a list that cannot be read. */
export interface Construction {
  kind: Constructor;
  code: readonly Node[] | undefined;
}

type Call = NodeOf<'CallExpression'> | NodeOf<'NewExpression'>;

/** How many names and conditions are followed to a constructor. It also ends `const a = a`. */
const maxSteps = 8;

/** A function that is written here, or its prototype: `(async () => {})` or `Object.getPrototypeOf(…)` of it. */
function isOwnFunction(node: Node, context: BindingContext): boolean {
  const inner = strip(node);
  if (inner.type !== 'CallExpression') {
    return isFunction(inner);
  }
  const callee = strip(inner.callee);
  const [only] = inner.arguments;
  return (
    only !== undefined &&
    callee.type === 'MemberExpression' &&
    staticKey(callee.property, callee.computed) === 'getPrototypeOf' &&
    isGlobal(callee.object, 'Object', context) &&
    isFunction(strip(only))
  );
}

/** The value of a name that the code sets only once, such as a `const`, and where it is read. */
function heldValue(name: string, context: BindingContext): [Node, BindingContext] | undefined {
  // The writes of a `let` or a `var` are looked for only when the name has a value to follow.
  const declared = lookupCheck(context.scope, name);
  if (declared === undefined || declared.call || heldCheck(context.scope, name) === undefined) {
    return undefined;
  }
  const { imported, globals, nodeEnv, wrappers } = context;
  return [declared.test, { imported, globals, nodeEnv, wrappers, scope: declared.scope }];
}

/** The kind of a conditional: the first of these that one of its branches has. */
const either = (first: Constructor, second: Constructor): Constructor =>
  (['global', 'held'] as const).find(kind => kind === first || kind === second) ?? 'own';

/**
 * The constructor that `node` surely holds, or `undefined`. A name is followed to the value it was
 * declared with. Both branches of a conditional must hold one.
 */
export function constructorOf(
  node: Node,
  context: BindingContext,
  steps = maxSteps,
): Constructor | undefined {
  const inner = strip(node);
  if (isGlobal(inner, 'Function', context)) {
    return 'global';
  }
  if (inner.type === 'MemberExpression') {
    const isConstructor = staticKey(inner.property, inner.computed) === 'constructor';
    return isConstructor && isOwnFunction(inner.object, context) ? 'own' : undefined;
  }
  if (steps === 0) {
    return undefined;
  }
  if (inner.type === 'ConditionalExpression') {
    const first = constructorOf(inner.consequent, context, steps - 1);
    const second = first && constructorOf(inner.alternate, context, steps - 1);
    return first && second && either(first, second);
  }
  const held = inner.type === 'Identifier' ? heldValue(inner.name, context) : undefined;
  const kind = held && constructorOf(held[0], held[1], steps - 1);
  return kind === 'global' ? 'held' : kind;
}

/** The values of the list that `apply` or `Reflect.construct` passes on. */
function listed(list: Node | undefined): readonly Node[] | undefined {
  const inner = list === undefined ? undefined : strip(list);
  if (
    inner === undefined ||
    (inner.type === 'Literal' && inner.value === null) ||
    (inner.type === 'Identifier' && inner.name === 'undefined') ||
    (inner.type === 'UnaryExpression' && inner.operator === 'void')
  ) {
    return [];
  }
  if (inner.type !== 'ArrayExpression') {
    return undefined;
  }
  const elements = inner.elements.filter(element => element !== null);
  return elements.some(element => element.type === 'SpreadElement') ? undefined : elements;
}

/** A member call such as `object.method(…)`, when the method has a fixed name. */
function methodCall(node: Node): { object: Node; method: string; args: Node[] } | undefined {
  if (node.type !== 'CallExpression') {
    return undefined;
  }
  const callee = strip(node.callee);
  if (callee.type !== 'MemberExpression') {
    return undefined;
  }
  const method = staticKey(callee.property, callee.computed);
  return method === undefined ? undefined : { object: callee.object, method, args: node.arguments };
}

/** `values` without the `this` of the call, then `rest`. */
function bound(values: readonly Node[] | undefined, rest: readonly Node[]): Node[] | undefined {
  return values === undefined ? undefined : [...values.slice(1), ...rest];
}

/**
 * The constructor that `callee` gives with arguments bound: `Function.bind(null, code)`, or the
 * `Function.bind.apply(Function, [null, code])` that compilers write for `new Function(...list)`.
 * `rest` holds the arguments of the call of it.
 */
function boundCall(
  callee: Node,
  rest: readonly Node[],
  context: BindingContext,
): Construction | undefined {
  const call = methodCall(callee);
  if (call?.method === 'bind') {
    const kind = constructorOf(call.object, context);
    return kind && { kind, code: bound(call.args, rest) };
  }
  if (call === undefined || (call.method !== 'apply' && call.method !== 'call')) {
    return undefined;
  }
  const bind = strip(call.object);
  const [target, ...args] = call.args;
  if (
    target === undefined ||
    bind.type !== 'MemberExpression' ||
    staticKey(bind.property, bind.computed) !== 'bind'
  ) {
    return undefined;
  }
  const kind = constructorOf(target, context);
  const values = call.method === 'call' ? args : listed(args[0]);
  return kind && { kind, code: bound(values, rest) };
}

/**
 * `Function.call(…)`, `Function.apply(…)` and `Reflect.construct(Function, …)`. For `call` and
 * `apply`, only `Function` counts: `fn.apply(…)` calls `fn`.
 */
function throughMethod(node: Call, context: BindingContext): Construction | undefined {
  const call = methodCall(node);
  if (call === undefined) {
    return undefined;
  }
  const { object, method, args } = call;
  if (method === 'construct' && isGlobal(object, 'Reflect', context)) {
    const [target, list] = args;
    const kind = target && constructorOf(target, context);
    return kind && { kind, code: listed(list) };
  }
  const kind = method === 'call' || method === 'apply' ? constructorOf(object, context) : undefined;
  if (kind === undefined || kind === 'own') {
    return undefined;
  }
  return { kind, code: method === 'call' ? args.slice(1) : listed(args[1]) };
}

/** What `node` builds a function with, when it calls a constructor of functions in any form. */
export function constructionOf(node: Call, context: BindingContext): Construction | undefined {
  const kind = constructorOf(node.callee, context);
  if (kind !== undefined) {
    return { kind, code: node.arguments };
  }
  return boundCall(strip(node.callee), node.arguments, context) ?? throughMethod(node, context);
}
