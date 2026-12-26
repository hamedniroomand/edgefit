import type { Node } from 'oxc-parser';

import { globalGuard } from './api-guards.ts';
import { chainTemps, strip, unwrap } from './ast.ts';
import type { NodeOf } from './ast.ts';
import type { BindingContext } from './bindings.ts';
import { isCheckedOperand } from './checked-operands.ts';
import type { GlobalGuard } from './guard-stack.ts';
import { parens } from './lowered-tests.ts';
import { isFeatureCheck } from './refs.ts';
import { isDiscarded } from './statement-use.ts';
import { breaksOnUndefined, hasNullishOperand } from './undefined-uses.ts';
import type { Consumer } from './undefined-uses.ts';

/** A temp that a compiler writes for a chain and its value, as `_b` in `(_b = (_a = x)?.y())?.z`. */
const holdsChain = (node: Node): boolean => {
  const temp = parens(node);
  return (
    temp.type === 'AssignmentExpression' &&
    chainTemps.has(temp) &&
    parens(temp.right).type === 'ChainExpression'
  );
};

/** A temp that a compiler writes, as in `(_a = x?.y)?.z`, holds the chain before it, so the chain goes on through it. */
function throughTemp(link: NodeOf<'MemberExpression'>): Node {
  const temp = parens(link.object);
  if (temp.type !== 'AssignmentExpression' || !chainTemps.has(temp)) {
    return link.object;
  }
  const value = parens(temp.right);
  if (value.type !== 'ChainExpression') {
    return value;
  }
  // The temp of `(x?.y).z` holds a whole chain, and the `.z` ends it.
  return link.optional ? value.expression : link.object;
}

/**
 * The object of the first `?.` link of the chain that ends at `node`. A wrapper such as `(x)` ends
 * the chain, so a link behind it does not count.
 */
function firstOptionalObject(node: Node): Node | undefined {
  let found: Node | undefined;
  for (let link = node; link.type === 'MemberExpression'; link = throughTemp(link)) {
    if (link.optional) {
      found = link.object;
    }
  }
  return found;
}

/**
 * The end of the chain: `node` without the wrappers above it, such as `(x)`, `x!` and the `ChainExpression`
 * itself. An `await` is not read through, so an awaited read of a member is not covered. An awaited
 * call is, because its chain ends below the `await`.
 */
function chainEnd(node: Node): Node | undefined {
  let end = node;
  for (let inner = unwrap(end); inner !== undefined; inner = unwrap(end)) {
    if (end.type === 'AwaitExpression') {
      return undefined;
    }
    end = inner;
  }
  return end;
}

/** Whether `ancestor` is the next link of the chain: `.y` or `()` on `value`. */
const isLink = (ancestor: Node, value: Node): boolean =>
  ((ancestor.type === 'MemberExpression' && ancestor.object === value) ||
    (ancestor.type === 'CallExpression' && ancestor.callee === value)) &&
  (ancestor.optional || !holdsChain(value));

/**
 * A compiler writes a temp for the value of a chain that goes on behind a call, as in `x.y?.z()?.w`.
 * The restored tree is `(_b = (_a = x.y)?.z())?.w`. The temp and the `ChainExpression` inside it are not
 * wrappers of the source, so they do not end the chain.
 */
const isCompilerTemp = (node: Node | undefined): boolean =>
  node?.type === 'AssignmentExpression' && chainTemps.has(node);

/**
 * What receives the value of the chain that ends at `node`. The links of the chain come first. Then
 * come the wrappers that pass the value on: the `ChainExpression`, the parentheses and the temp
 * that a compiler writes. A link behind a wrapper is not part of the chain, as in `(a?.b).c`. A
 * temp that holds a chain is the exception for a `?.` link, as in `(_a = x?.y)?.z`.
 * `outer` holds the ancestors above `parent`.
 */
function chainConsumer(
  node: Node,
  parent: Node | undefined,
  outer: readonly Node[],
): Consumer | undefined {
  const above = parent === undefined ? [] : [parent, ...outer];
  let value = node;
  const inner = unwrap(node);
  let inChain = inner === undefined || isCompilerTemp(inner);
  let index = 0;
  for (let next = above[0]; next !== undefined; next = above[index]) {
    const isWrapper = next.type !== 'AwaitExpression' && unwrap(next) === value;
    if (!(inChain && isLink(next, value)) && !isWrapper) {
      break;
    }
    const inTemp =
      isCompilerTemp(next) || isCompilerTemp(above[index + 1]) || isCompilerTemp(value);
    inChain = inChain && (!isWrapper || inTemp);
    value = next;
    index += 1;
  }
  const consumer = above[index];
  return consumer === undefined
    ? undefined
    : { value, parent: consumer, outer: above.slice(index + 1) };
}

/** The place that receives `value`, above the wrappers that pass it on, as in `(n && x)` or `x!`. */
function throughWrappers(value: Node, outer: readonly Node[]): Consumer | undefined {
  let current = value;
  let index = 0;
  for (let next = outer[0]; next !== undefined; next = outer[index]) {
    if (next.type === 'AwaitExpression' || unwrap(next) !== current) {
      return { value: current, parent: next, outer: outer.slice(index + 1) };
    }
    current = next;
    index += 1;
  }
  return undefined;
}

/**
 * Whether the value of the chain goes where `undefined` does no harm: a check, an operand of `||` or `??`, or a place where nothing reads the value.
 * The value of `n && X` is `X` or a falsy `n`, so `X` goes where the `&&` goes. A place that tests the
 * `&&`, or that takes it as an operand of `||` or `??`, handles an absent `X` too.
 */
function handlesAbsence(consumer: Consumer, context: BindingContext): boolean {
  const { value, parent, outer } = consumer;
  if (
    isDiscarded(value, [...outer.toReversed(), parent]) ||
    isFeatureCheck(value, parent) ||
    (isCheckedOperand(value, parent, outer, context) && !hasNullishOperand(parent))
  ) {
    return true;
  }
  // The right side of `&&`, and either side of `||`, goes to the same place as the whole, where
  // only its truth may count: `if (n || X)`, or `(n || X) && h()` as a minifier writes it.
  const passes =
    parent.type === 'LogicalExpression' &&
    (parent.operator === '||' || (parent.operator === '&&' && parent.right === value));
  if (!passes) {
    return false;
  }
  const next = throughWrappers(parent, outer);
  return next !== undefined && handlesAbsence(next, context);
}

/**
 * What a `?.` link right after a global says about a use: `guards` when the use only runs where the
 * global exists, and `givesUndefined`, the name of the global, when the value goes on and the code
 * does nothing with it that throws on `undefined`.
 */
export type OptionalGuards = { guards: GlobalGuard[]; givesUndefined?: string };

/**
 * A `?.` link right after a property of the global object stops the rest of its chain when the
 * global is missing, as in `globalThis.Deno?.env.toObject()`. So the use runs only where the global
 * exists, unless other code fills the global. A bare name is not covered, because `Deno?.x` throws a
 * ReferenceError when `Deno` is not declared. A module is not covered either, because its value is
 * not always `undefined` when it is missing. A value that goes on, such as `return
 * globalThis.Deno?.env.toObject()`, can reach a use that throws, so it is not guarded. It breaks
 * only when the code around it shows such a use, see `breaksOnUndefined`.
 * `node` is the end of the chain that the use follows, `parent` is its parent, and `outer` holds
 * the ancestors above `parent`, nearest first.
 */
export function optionalGlobalGuards(
  node: Node,
  parent: Node | undefined,
  outer: readonly Node[],
  context: BindingContext,
): OptionalGuards {
  const end = chainEnd(node);
  // An awaited read of a member has no end here. It is never guarded, but its value goes on.
  const object = firstOptionalObject(end ?? strip(node));
  // A compiler writes the object as `(_a = globalThis.Deno)`, which `strip` reads as the member.
  if (object === undefined || strip(object).type !== 'MemberExpression') {
    return { guards: [] };
  }
  const guards = globalGuard(object, true, context);
  const consumer = chainConsumer(node, parent, outer);
  if (consumer === undefined || guards[0] === undefined) {
    return { guards: [] };
  }
  if (end !== undefined && handlesAbsence(consumer, context)) {
    return { guards };
  }
  return breaksOnUndefined(consumer, context.scope)
    ? { guards: [] }
    : { guards: [], givesUndefined: guards[0].condition.name };
}
