import type { Node } from 'oxc-parser';

import { strip } from '@/extract/ast.ts';

import { mentionsIn } from './builder.ts';
import type { ShapeBuilder } from './builder.ts';
import { runsNothing } from './cjs-own-exports.ts';

/** A statement at the top level that only adds to a class or a function: a write, or a call with its prototype. */
export interface ClassWrite {
  node: Node;
  /** The class or the function. */
  target: string;
  /** The value of `target.key = value`. */
  value?: Node;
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

/** Reads `target.key = value` and `call(target.prototype, …)`. */
export function classWrite(statement: Node, expression: Node): ClassWrite | undefined {
  if (expression.type === 'AssignmentExpression' && expression.operator === '=') {
    const target = ownerOf(expression.left);
    const value = expression.right;
    return target === undefined
      ? undefined
      : { node: statement, target, value, sources: [], runs: [value] };
  }
  if (expression.type !== 'CallExpression') {
    return undefined;
  }
  const [first, ...rest] = expression.arguments;
  const target = prototypeOwner(first);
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

const collections = new Set(['Map', 'Set', 'WeakMap', 'WeakSet']);

/**
 * Whether evaluating the value runs no code of a package: a function, a lazy class, a literal, a
 * name that the module declares or imports, or a member of one, and an array or a built-in
 * collection of such values. Any other name can be a global that the target lacks, which throws.
 */
function onlyHolds(node: Node, known: (name: string) => boolean): boolean {
  const value = strip(node);
  if (value.type === 'Identifier') {
    return known(value.name);
  }
  if (value.type === 'MemberExpression') {
    const owner = ownerOf(value);
    return owner !== undefined && known(owner);
  }
  if (value.type === 'ArrayExpression') {
    return value.elements.every(
      item =>
        item === null || onlyHolds(item.type === 'SpreadElement' ? item.argument : item, known),
    );
  }
  if (value.type === 'NewExpression') {
    const { callee } = value;
    return (
      callee.type === 'Identifier' &&
      collections.has(callee.name) &&
      !known(callee.name) &&
      value.arguments.every(item => item.type !== 'SpreadElement' && onlyHolds(item, known))
    );
  }
  return runsNothing(value);
}

/** The classes at the top level that have a setter, which a write such as `target.key = value` can run. */
function classesWithSetters(body: readonly Node[]): Set<string> {
  return new Set(
    body.flatMap(node =>
      node.type === 'ClassDeclaration' &&
      node.id !== null &&
      node.body.body.some(member => member.type === 'MethodDefinition' && member.kind === 'set')
        ? [node.id.name]
        : [],
    ),
  );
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
  const { declared, imports } = builder.shape;
  const setters = classesWithSetters(body);
  const known = (name: string): boolean => declared.has(name) || imports.has(name);
  for (const { node, target, value, sources, runs } of writes) {
    const runsSetter = value !== undefined && setters.has(target);
    const units = imports.has(target) || runsSetter ? undefined : declared.get(target);
    if (units === undefined) {
      builder.unit(node);
    } else if (value !== undefined && onlyHolds(value, known)) {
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
