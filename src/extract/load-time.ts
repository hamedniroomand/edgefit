import type { Node } from 'oxc-parser';

import { isFunction, staticKey } from './ast.ts';
import { passesOn } from './refs.ts';

const loops = new Set([
  'WhileStatement',
  'DoWhileStatement',
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
]);
const logicalAssignments = new Set(['??=', '||=', '&&=']);

/** Whether `child` runs only sometimes, or later, when `parent` runs. */
export function defers(parent: Node, child: Node): boolean {
  if (isFunction(parent) || parent.type === 'TryStatement' || parent.type === 'SwitchCase') {
    return true;
  }
  if (parent.type === 'IfStatement') {
    return child === parent.consequent || child === parent.alternate;
  }
  if (parent.type === 'ConditionalExpression') {
    return child !== parent.test;
  }
  if (parent.type === 'LogicalExpression') {
    return child === parent.right;
  }
  if (parent.type === 'AssignmentExpression') {
    return logicalAssignments.has(parent.operator) && child === parent.right;
  }
  if (parent.type === 'PropertyDefinition' || parent.type === 'AccessorProperty') {
    return !parent.static && child === parent.value;
  }
  return loops.has(parent.type) && 'body' in parent && child === parent.body;
}

/** Whether a function sits around the code at the top of `stack`. The function may never run. */
export function insideFunction(stack: readonly Node[]): boolean {
  return stack.some(node => isFunction(node));
}

/**
 * Whether the code at the top of `stack`, the ancestors of a node from the program down, runs when
 * the module loads: no function, branch, loop, `try` or `switch` case sits around it.
 */
export function runsAtLoad(stack: readonly Node[]): boolean {
  for (let index = stack.length - 1; index > 0; index -= 1) {
    const parent = stack[index - 1];
    const child = stack[index];
    if (parent !== undefined && child !== undefined && defers(parent, child)) {
      return false;
    }
  }
  return true;
}

// Array methods that call their function at once, and the helpers of esbuild whose function is the
// body of a module, which runs on the first load of it.
const callsAtOnce = new Set(
  'every filter find findIndex flatMap forEach map reduce reduceRight some sort'.split(' '),
);
const moduleHelpers = new Set(['__commonJS', '__commonJSMin', '__esm', '__esmMin']);

/** Whether `call` runs the function `value`: it is the callee, or an argument that is called at once. */
function calls(call: Node, value: Node, above: Node | undefined): boolean {
  if (call.type === 'MemberExpression' && call.object === value) {
    const key = staticKey(call.property, call.computed);
    const invoked = above?.type === 'CallExpression' && above.callee === call;
    return invoked && (key === 'call' || key === 'apply');
  }
  if (call.type !== 'CallExpression' && call.type !== 'NewExpression') {
    return false;
  }
  if (call.callee === value) {
    return true;
  }
  const { callee } = call;
  if (callee.type === 'Identifier') {
    return moduleHelpers.has(callee.name);
  }
  const key = callee.type === 'MemberExpression' && staticKey(callee.property, callee.computed);
  return typeof key === 'string' && callsAtOnce.has(key);
}

/** Whether the function at `index` of `stack` surely runs where it is written, such as an IIFE. */
function runsAtOnce(stack: readonly Node[], index: number): boolean {
  let value = stack[index];
  if (value === undefined || !isFunction(value) || ('generator' in value && value.generator)) {
    return false;
  }
  // `__commonJS` takes an object with the function as its only method.
  let up = index - 1;
  if (stack[up]?.type === 'Property' && stack[up - 1]?.type === 'ObjectExpression') {
    value = stack[up - 1];
    up -= 2;
  }
  let parent = stack[up];
  while (value !== undefined && parent !== undefined && passesOn(parent, value)) {
    value = parent;
    up -= 1;
    parent = stack[up];
  }
  return value !== undefined && parent !== undefined && calls(parent, value, stack[up - 1]);
}

/**
 * Whether the code at the top of `stack` may run while the module loads: no function sits around
 * it, apart from one that is called where it is written. A branch, a loop or a `try` does not
 * matter. A field of a class instance waits for the instance, as a function does.
 */
export function runsWhileLoading(stack: readonly Node[]): boolean {
  return stack.every((node, index) => {
    const parent = stack[index - 1];
    if (
      (parent?.type === 'PropertyDefinition' || parent?.type === 'AccessorProperty') &&
      !parent.static &&
      parent.value === node
    ) {
      return false;
    }
    return !isFunction(node) || runsAtOnce(stack, index);
  });
}
