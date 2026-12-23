import type { Node } from 'oxc-parser';

import { isFunction, strip } from '@/extract/ast.ts';
import type { FunctionNode, NodeOf } from '@/extract/ast.ts';
import { namesSetAgain } from '@/extract/set-again.ts';

import type { ShapeBuilder, Unit } from './builder.ts';
import { accessorsOf } from './cjs-accessors.ts';
import { holdsOf, onlyHolds } from './cjs-class-writes.ts';
import { exportKey, isExportsObject } from './cjs-forms.ts';
import type { Call } from './cjs-forms.ts';
import { addKeptExport } from './cjs-instances.ts';

type New = NodeOf<'NewExpression'>;

/** Whether a call of the function only makes another function: `function f(a) { return () => a(); }`. */
function onlyMakesFunction(node: FunctionNode): boolean {
  const { body, params } = node;
  if (node.async || node.generator || params.some(param => param.type !== 'Identifier')) {
    return false;
  }
  if (body?.type !== 'BlockStatement') {
    return body !== null && isFunction(strip(body));
  }
  const [statement, ...rest] = body.body;
  return (
    rest.length === 0 &&
    statement?.type === 'ReturnStatement' &&
    statement.argument !== null &&
    isFunction(strip(statement.argument))
  );
}

/** The top-level functions whose call only makes another function, by the name that always holds them. */
function factoriesOf(body: readonly Node[]): Set<string> {
  const again = namesSetAgain(body);
  const names = new Set<string>();
  const add = (name: string | undefined, value: Node | null): void => {
    const fn = value === null ? undefined : strip(value);
    if (
      name !== undefined &&
      fn !== undefined &&
      isFunction(fn) &&
      !again.has(name) &&
      onlyMakesFunction(fn)
    ) {
      names.add(name);
    }
  };
  for (const statement of body) {
    if (statement.type === 'FunctionDeclaration') {
      add(statement.id?.name, statement);
    } else if (statement.type === 'VariableDeclaration') {
      for (const { id, init } of statement.declarations) {
        add(id.type === 'Identifier' ? id.name : undefined, init);
      }
    }
  }
  return names;
}

/** The export name and the value of `exports.name = make(…)` or `exports.name = new Name(…)`. */
function madeExport(statement: Node): { name: string; value: Call | New } | undefined {
  const write = statement.type === 'ExpressionStatement' ? strip(statement.expression) : statement;
  if (write.type !== 'AssignmentExpression' || write.operator !== '=') {
    return undefined;
  }
  const left = strip(write.left);
  const value = strip(write.right);
  return left.type === 'MemberExpression' &&
    !left.computed &&
    left.property.type === 'Identifier' &&
    isExportsObject(left.object) &&
    (value.type === 'CallExpression' || value.type === 'NewExpression')
    ? { name: left.property.name, value }
    : undefined;
}

/** The unit of an export whose value the module computes when it loads. */
function loadTimeUnit({ shape }: ShapeBuilder, name: string, value: Node): Unit | undefined {
  const source = shape.exports.get(name);
  const unit = shape.units.find(item => item.start === value.start && item.end === value.end);
  return source !== undefined &&
    'local' in source &&
    source.local === exportKey(name) &&
    unit?.name === undefined
    ? unit
    : undefined;
}

/**
 * Lets an export that the module makes at load wait for its use. The value was filed as code that
 * runs when the module loads. In `exports.name = make(…)`, nothing runs when the call only makes a
 * function and its arguments run nothing. In `exports.name = new Name(…)`, the constructor runs.
 */
export function addMadeExports(builder: ShapeBuilder, body: readonly Node[]): void {
  const made = body.flatMap(statement => madeExport(statement) ?? []);
  if (made.length === 0) {
    return;
  }
  const { declared } = builder.shape;
  const factories = factoriesOf(body);
  const holds = holdsOf(builder, accessorsOf(body));
  for (const { name, value } of made) {
    const key = exportKey(name);
    const unit = loadTimeUnit(builder, name, value);
    if (unit === undefined) {
      continue;
    }
    if (value.type === 'NewExpression') {
      addKeptExport(builder, unit, key, value);
    } else if (
      value.callee.type === 'Identifier' &&
      factories.has(value.callee.name) &&
      value.arguments.every(item => item.type !== 'SpreadElement' && onlyHolds(item, holds))
    ) {
      unit.name = key;
      declared.set(key, [...(declared.get(key) ?? []), unit]);
    }
  }
}
