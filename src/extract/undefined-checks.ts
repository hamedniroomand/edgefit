import { isTest } from './test-places.ts';
import type { Consumer } from './undefined-uses.ts';

const comparisons = new Set(['==', '===', '!=', '!==', 'instanceof']);

/** Whether the place checks the value before a use of it: `if (v)`, `!v`, `v && …`, `v == null`, `v?.x` and alike. */
export function isCheckOf({ value, parent }: Consumer): boolean {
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
    return (
      (parent.callee === value && parent.optional) ||
      (parent.callee.type === 'Identifier' && parent.callee.name === 'Boolean')
    );
  }
  if (parent.type === 'SwitchStatement') {
    return parent.discriminant === value;
  }
  return isTest(value, parent);
}
