import type { Node } from 'oxc-parser';

import { isFunction, strip } from '@/extract/ast.ts';
import type { FunctionNode } from '@/extract/ast.ts';
import { namesSetAgain } from '@/extract/set-again.ts';

import type { ShapeBuilder } from './builder.ts';
import { accessorsOf } from './cjs-accessors.ts';
import { holdsOf, onlyHolds } from './cjs-class-writes.ts';
import { exportKey, isExportsObject } from './cjs-forms.ts';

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

/** The export name and the call of `exports.name = make(…)`. */
function calledExport(statement: Node): { name: string; call: Node } | undefined {
  const write = statement.type === 'ExpressionStatement' ? strip(statement.expression) : statement;
  if (write.type !== 'AssignmentExpression' || write.operator !== '=') {
    return undefined;
  }
  const left = strip(write.left);
  const call = strip(write.right);
  return left.type === 'MemberExpression' &&
    !left.computed &&
    left.property.type === 'Identifier' &&
    isExportsObject(left.object) &&
    call.type === 'CallExpression'
    ? { name: left.property.name, call }
    : undefined;
}

/**
 * Lets `exports.name = make(…)` wait for the export to be used, when the call only makes a function
 * and its arguments run nothing. The call was filed as code that runs when the module loads.
 */
export function addFactoryExports(builder: ShapeBuilder, body: readonly Node[]): void {
  const calls = body.flatMap(statement => calledExport(statement) ?? []);
  if (calls.length === 0) {
    return;
  }
  const { declared, exports, units } = builder.shape;
  const factories = factoriesOf(body);
  const holds = holdsOf(builder, accessorsOf(body));
  for (const { name, call } of calls) {
    const key = exportKey(name);
    const source = exports.get(name);
    const unit = units.find(item => item.start === call.start && item.end === call.end);
    if (
      call.type === 'CallExpression' &&
      call.callee.type === 'Identifier' &&
      factories.has(call.callee.name) &&
      call.arguments.every(item => item.type !== 'SpreadElement' && onlyHolds(item, holds)) &&
      source !== undefined &&
      'local' in source &&
      source.local === key &&
      unit !== undefined &&
      unit.name === undefined
    ) {
      unit.name = key;
      declared.set(key, [...(declared.get(key) ?? []), unit]);
    }
  }
}
