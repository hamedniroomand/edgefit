import { isBooleanCall } from './safe-reads.ts';
import type { Scope } from './scope.ts';
import { isTest } from './test-places.ts';
import type { Consumer } from './undefined-uses.ts';

const comparisons = new Set(['==', '===', '!=', '!==', 'instanceof']);

/** Whether the place checks the value before a use of it: `if (v)`, `!v`, `v && …`, `v == null`, `v?.x` and alike. */
export function isCheckOf({ value, parent }: Consumer, scope: Scope): boolean {
  // Either operand counts, because the check can come later: `const ok = n && v; if (ok) v.x`.
  if (parent.type === 'LogicalExpression') {
    return true;
  }
  if (parent.type === 'UnaryExpression') {
    return parent.operator === '!' || parent.operator === 'typeof';
  }
  if (parent.type === 'BinaryExpression') {
    // The right side of `instanceof` throws on `undefined`.
    return (
      comparisons.has(parent.operator) &&
      (parent.operator !== 'instanceof' || parent.left === value)
    );
  }
  if (parent.type === 'MemberExpression') {
    return parent.object === value && parent.optional;
  }
  if (parent.type === 'CallExpression') {
    return (parent.callee === value && parent.optional) || isBooleanCall(value, parent, scope);
  }
  if (parent.type === 'SwitchStatement') {
    return parent.discriminant === value;
  }
  return isTest(value, parent);
}
