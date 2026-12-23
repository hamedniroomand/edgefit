import type { Node } from 'oxc-parser';

import { strip } from '@/extract/ast.ts';
import type { NodeOf } from '@/extract/ast.ts';

import { mentionsIn } from './builder.ts';
import type { ShapeBuilder } from './builder.ts';
import { accessorsOf } from './cjs-accessors.ts';
import type { RunsAccessor } from './cjs-accessors.ts';
import { isName } from './cjs-forms.ts';
import type { Call } from './cjs-forms.ts';
import { runsNothing } from './cjs-own-exports.ts';

export { addClass } from './class-units.ts';

type Assignment = NodeOf<'AssignmentExpression'>;

/** A statement at the top level that only adds to a class or a function: a write, or a call with its prototype. */
export interface ClassWrite {
  node: Node;
  /** The class or the function. */
  target: string;
  /** The members and the value of `target.key = value`, or of a chain such as `target.a = target.b = value`. */
  write?: { members: Node[]; value: Node };
  /** The other classes whose prototypes the call gets, as in `mixin(target.prototype, source.prototype)`. */
  sources: string[];
  /** The parts that run when the module loads. */
  runs: Node[];
}

/** The name that `name.a.b` starts with. */
function ownerOf(node: Node): string | undefined {
  let current = strip(node);
  if (current.type !== 'MemberExpression') {
    return undefined;
  }
  while (current.type === 'MemberExpression' && !current.computed) {
    current = strip(current.object);
  }
  return current.type === 'Identifier' ? current.name : undefined;
}

/** `name` of `name.prototype`. */
function prototypeOwner(node: Node | undefined): string | undefined {
  const inner = node === undefined ? undefined : strip(node);
  return inner?.type === 'MemberExpression' &&
    !inner.computed &&
    inner.object.type === 'Identifier' &&
    inner.property.type === 'Identifier' &&
    inner.property.name === 'prototype'
    ? inner.object.name
    : undefined;
}

const definers = new Set(['defineProperties', 'defineProperty']);

/** `name` of `Object.defineProperty(name, …)` and `Object.defineProperties(name, …)`, which only add to the object. */
function definedOn({ callee, arguments: args }: Call): string | undefined {
  const first = args[0] === undefined ? undefined : strip(args[0]);
  return callee.type === 'MemberExpression' &&
    !callee.computed &&
    isName(callee.object, 'Object') &&
    callee.property.type === 'Identifier' &&
    definers.has(callee.property.name) &&
    first?.type === 'Identifier'
    ? first.name
    : undefined;
}

/** Reads `target.key = value`, and a chain of such writes into the same target. */
function memberWrite(statement: Node, expression: Assignment): ClassWrite | undefined {
  const target = ownerOf(expression.left);
  if (target === undefined) {
    return undefined;
  }
  const members: Node[] = [expression.left];
  let value = strip(expression.right);
  while (
    value.type === 'AssignmentExpression' &&
    value.operator === '=' &&
    ownerOf(value.left) === target
  ) {
    members.push(value.left);
    value = strip(value.right);
  }
  return { node: statement, target, write: { members, value }, sources: [], runs: [value] };
}

/** Reads `target.key = value`, `call(target.prototype, …)` and `Object.defineProperties(target, …)`. */
export function classWrite(statement: Node, expression: Node): ClassWrite | undefined {
  if (expression.type === 'AssignmentExpression' && expression.operator === '=') {
    return memberWrite(statement, expression);
  }
  if (expression.type !== 'CallExpression') {
    return undefined;
  }
  const [first, ...rest] = expression.arguments;
  const target = prototypeOwner(first) ?? definedOn(expression);
  return target === undefined
    ? undefined
    : {
        node: statement,
        target,
        sources: rest.flatMap(argument => prototypeOwner(argument) ?? []),
        runs: [
          expression.callee,
          ...rest.filter(argument => prototypeOwner(argument) === undefined),
        ],
      };
}

/** Whether a read of the name, or of the member that starts with it, runs no code and cannot throw. */
export type Holds = (name: string, member?: Node) => boolean;

const collections = new Set(['Map', 'Set', 'WeakMap', 'WeakSet']);

/**
 * Whether evaluating the value runs no code of a package: a function, a lazy class, a literal, a
 * name that the module declares or imports, or a member of one that is no getter, and an array or
 * a built-in collection of such values. Any other name can be a global that the target lacks,
 * which throws.
 */
export function onlyHolds(node: Node, holds: Holds): boolean {
  const value = strip(node);
  if (value.type === 'Identifier') {
    return holds(value.name);
  }
  if (value.type === 'MemberExpression') {
    const owner = ownerOf(value);
    return owner !== undefined && holds(owner, value);
  }
  if (value.type === 'ArrayExpression') {
    return value.elements.every(
      item =>
        item === null || onlyHolds(item.type === 'SpreadElement' ? item.argument : item, holds),
    );
  }
  if (value.type === 'NewExpression') {
    const { callee } = value;
    return (
      callee.type === 'Identifier' &&
      collections.has(callee.name) &&
      !holds(callee.name) &&
      value.arguments.every(item => item.type !== 'SpreadElement' && onlyHolds(item, holds))
    );
  }
  return runsNothing(value);
}

/** The names of the module that `onlyHolds` can read. Every declaration must be filed before. */
export function holdsOf({ shape }: ShapeBuilder, runsAccessor: RunsAccessor): Holds {
  return (name, member) =>
    (shape.declared.has(name) || shape.imports.has(name)) &&
    (member === undefined || !runsAccessor(member));
}

/** Files what a write adds under the class. `this` in an added function is the class or an instance, not the exports. */
function addHeld(builder: ShapeBuilder, node: Node, target: string): void {
  builder.unit(node, target);
  const { mentions } = builder.shape.units.at(-1) ?? { mentions: new Set<string>() };
  for (const mention of mentions) {
    if (mention.startsWith('fn:')) {
      mentions.delete(mention);
    }
  }
}

/**
 * Files the statements that only add to a class or a function that waits to be used. What the
 * statement runs counts when the module loads, but the statement is no use of the class, so its
 * methods do not count with it. What it adds counts once the class is used.
 *
 * A function that gets a prototype can call its methods, and then this misses them. Code does not do
 * that when a module loads: there is no instance for the methods to work on.
 */
export function addClassWrites(
  builder: ShapeBuilder,
  body: readonly Node[],
  writes: readonly ClassWrite[],
): void {
  if (writes.length === 0) {
    return;
  }
  const { declared, imports } = builder.shape;
  const runsAccessor = accessorsOf(body);
  const holds = holdsOf(builder, runsAccessor);
  for (const { node, target, write, sources, runs } of writes) {
    const runsSetter = write?.members.some(member => runsAccessor(member)) === true;
    const units = imports.has(target) || runsSetter ? undefined : declared.get(target);
    if (units === undefined) {
      builder.unit(node);
    } else if (write !== undefined && onlyHolds(write.value, holds)) {
      addHeld(builder, node, target);
    } else {
      const mentions = new Set<string>();
      for (const part of runs) {
        mentionsIn(part, mentions);
      }
      builder.unit(node, undefined, mentions);
      for (const unit of units) {
        for (const source of sources) {
          unit.mentions.add(source);
        }
      }
    }
  }
}
