import type { Node } from 'oxc-parser';

import { strip } from './ast.ts';
import type { NodeOf } from './ast.ts';
import { constantOf } from './constants.ts';
import type { VisitContext } from './context.ts';
import type { Guard } from './guard-stack.ts';
import { insideFunction } from './load-time.ts';

/** Values that are never nullish once they are made. */
const madeTypes = new Set([
  'ArrowFunctionExpression',
  'ArrayExpression',
  'ClassExpression',
  'FunctionExpression',
  'NewExpression',
  'ObjectExpression',
]);

/**
 * Whether a value written to a global may be `null` or `undefined`, so a later store such as
 * `globalThis.x ??= value` may run. `functions` holds the plain names of the file that stand for a
 * function. A falsy value that is not nullish, such as `false`, keeps the checks: a `??` or `??=`
 * then never runs, and edgefit does not tell it from `||` or `!` in a guard.
 */
function mayBeNullish(node: Node, functions: ReadonlyMap<string, unknown>): boolean {
  const value = strip(node);
  if (madeTypes.has(value.type)) {
    return false;
  }
  if (value.type === 'Identifier' && functions.has(value.name)) {
    return false;
  }
  // An unknown value may be nullish.
  const known = constantOf(value)?.value ?? null;
  return known === null;
}

const globalName = (ref: { module: string; path: readonly string[]; global?: true }): string =>
  ref.global === true ? ref.module : (ref.path[0] ?? '');

/**
 * Whether a guard still holds after the file set each global of `cleared` to a value that may be
 * nullish, as in `globalThis.fetch = undefined`. A guard that says the code runs only when such a
 * global is missing no longer holds, because the global can be missing on any target: a store such
 * as `globalThis.fetch ??= value`, the right side of `globalThis.fetch ?? value`, and the code
 * behind `if (!globalThis.fetch)` or in the `else` of `if (globalThis.fetch)`.
 */
export function holdsAfterWrites(guard: Guard, cleared: ReadonlySet<string>): boolean {
  if (cleared.size === 0) {
    return true;
  }
  if (guard.kind === 'polyfill') {
    return !cleared.has(globalName(guard.ref));
  }
  if (guard.kind === 'global') {
    return guard.condition.present || !cleared.has(guard.condition.name);
  }
  if (guard.kind === 'failed') {
    return !guard.conditions.some(
      condition =>
        condition.present &&
        ((condition.kind === 'global' && cleared.has(condition.name)) ||
          (condition.kind === 'api' &&
            condition.ref.module === '*globals*' &&
            condition.ref.path.length === 1 &&
            cleared.has(globalName(condition.ref)))),
    );
  }
  return true;
}

/**
 * Notes a write of the global `name` on the global object, as in `globalThis.name = value`. A write
 * outside a function lets a later read at load find the global. A write that is not a store of a
 * polyfill, and whose value may be nullish, ends the checks that the target has the global.
 */
export function noteGlobalWrite(
  node: NodeOf<'AssignmentExpression'>,
  name: string | undefined,
  polyfill: boolean,
  context: VisitContext,
): void {
  if (name === undefined) {
    return;
  }
  context.collector.setAnywhere.add(name);
  // A write in a branch or a `try` may run, and then the read after it may find the global. A
  // write in a function may never run, and edgefit reports only a read that certainly fails.
  if (!insideFunction(context.collector.stack)) {
    context.collector.written.add(name);
  }
  if (!polyfill && mayBeNullish(node.right, context.functions)) {
    context.collector.guards.cleared.add(name);
  }
}
