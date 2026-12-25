import type { Node, Program } from 'oxc-parser';

import type { Usage } from '@/types.ts';

import { childNodes, isFunction, staticKey, strip, stringLiteral } from './ast.ts';

/** A node with the nodes around it, nearest first. */
interface Placed {
  node: Node;
  outer: Placed | undefined;
}

/** The property of `process.versions` that a runtime sets, by its global. */
const versionKeys = new Map([
  ['Deno', 'deno'],
  ['Bun', 'bun'],
]);

function propertyOf(node: Node): string | undefined {
  return node.type === 'MemberExpression' ? staticKey(node.property, node.computed) : undefined;
}

/** Whether `node` asks if the runtime of the global `name` is there. */
function isCheck(node: Node, name: string): boolean {
  if (node.type === 'UnaryExpression' && node.operator === 'typeof') {
    const tested = strip(node.argument);
    return tested.type === 'Identifier' ? tested.name === name : propertyOf(tested) === name;
  }
  if (node.type === 'BinaryExpression') {
    return node.operator === 'in' && stringLiteral(node.left) === name;
  }
  return (
    node.type === 'MemberExpression' &&
    propertyOf(node) === versionKeys.get(name) &&
    propertyOf(strip(node.object)) === 'versions'
  );
}

/** Whether the code of `node` uses the global `name`, apart from a check of it. */
function uses(root: Node, name: string): boolean {
  const pending = [root];
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    if (node.type === 'Identifier' && node.name === name) {
      return true;
    }
    if (isCheck(node, name)) {
      continue;
    }
    for (const child of childNodes(node)) {
      if (node.type !== 'MemberExpression' || node.computed || child !== node.property) {
        pending.push(child);
      }
    }
  }
  return false;
}

/** The expression or the `if` that the result of a check goes into. */
function placeOf(check: Placed): Node {
  let { node } = check;
  for (let outer = check.outer; outer !== undefined; outer = outer.outer) {
    const parent = outer.node;
    if (parent.type === 'IfStatement') {
      return parent;
    }
    if (isFunction(parent) || !parent.type.endsWith('Expression')) {
      return node;
    }
    node = parent;
  }
  return node;
}

/**
 * Whether the file checks for the runtime of the global `name` and keeps the answer: it stores,
 * returns or passes it, as in `const runtime = typeof Deno === 'undefined' ? 'node' : 'deno'`, or
 * takes it as a `switch` case. A later test of that answer may guard a read, and edgefit cannot
 * always follow it. A check that has the read itself behind it, as in
 * `if (typeof Deno !== 'undefined') Deno.exit()`, does not count.
 */
function keepsCheck(program: Program, name: string): boolean {
  const pending: Placed[] = [{ node: program, outer: undefined }];
  for (let placed = pending.pop(); placed !== undefined; placed = pending.pop()) {
    if (isCheck(placed.node, name) && !uses(placeOf(placed), name)) {
      return true;
    }
    for (const child of childNodes(placed.node)) {
      pending.push({ node: child, outer: placed });
    }
  }
  return false;
}

/** Whether a global names a runtime, and so is also reported in the functions of a project. */
export function isRuntimeGlobal(name: string | undefined): boolean {
  return name !== undefined && versionKeys.has(name);
}

/**
 * Marks the bare reads of `Deno` and `Bun` in a file that sets the global or keeps a check of it.
 * Either may come after the read in the source, so this runs after the whole file is read.
 */
export function markHandledGlobals(
  usages: readonly Usage[],
  program: Program,
  set: ReadonlySet<string>,
): void {
  const reads = usages.filter(usage => usage.bare === true && isRuntimeGlobal(usage.api?.path[0]));
  for (const name of new Set(reads.map(usage => usage.api?.path[0] ?? ''))) {
    if (set.has(name) || keepsCheck(program, name)) {
      for (const usage of reads.filter(item => item.api?.path[0] === name)) {
        usage.handledByFile = true;
      }
    }
  }
}
