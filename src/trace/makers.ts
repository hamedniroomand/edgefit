import type { Node } from 'oxc-parser';

import { childNodes, isFunction, pushChildNodes, staticKey, strip } from '@/extract/ast.ts';
import type { FunctionNode, NodeOf } from '@/extract/ast.ts';

import { Scope, isOwnMember, memberKey, onlyKeeps } from './kept-values.ts';
import type { Keeper } from './kept-values.ts';

type ClassNode = NodeOf<'ClassDeclaration' | 'ClassExpression'>;

/** A class whose constructor only fills the instance: `new Name()` runs no method of it. */
export interface Maker {
  /** The name of the class that it extends. */
  parent: string | undefined;
  /** For each parameter that the constructor only keeps, the keys that it reads from the value. */
  keeps: ReadonlyMap<number, ReadonlySet<string>>;
  /** The keys that a getter of the class gives. */
  getters: ReadonlySet<string>;
}

/** An instance that a module makes at load and only keeps, which holds when each class is a `Maker`. */
export interface Make {
  name: string;
  /** The constructors that get the instance, and the parameter that holds it. */
  into: { name: string; index: number }[];
  /** The keys that code reads from the instance. */
  reads: ReadonlySet<string>;
}

/** `webidl.util.markAsUncloneable(this)`: the function of `node:worker_threads` that only marks an object. */
const markers = new Set(['markAsUncloneable']);

/** Whether the member runs when an instance is made: the constructor, or a field of the instance. */
export function fillsInstance(member: Node): boolean {
  return (
    (member.type === 'PropertyDefinition' && !member.static) ||
    (member.type === 'MethodDefinition' && member.kind === 'constructor')
  );
}

function isMarker(callee: Node): boolean {
  const inner = strip(callee);
  const name = inner.type === 'MemberExpression' && !inner.computed ? inner.property : inner;
  return name.type === 'Identifier' && markers.has(name.name);
}

/** Whether the code uses the instance only to write into it, so no method of the class can run. */
function onlyFills(node: Node): boolean {
  if (
    node.type === 'ThisExpression' ||
    node.type === 'Super' ||
    node.type === 'MetaProperty' ||
    (node.type === 'ReturnStatement' && node.argument !== null) ||
    (node.type === 'Identifier' && node.name === 'eval')
  ) {
    return false;
  }
  if (isFunction(node) && node.type !== 'ArrowFunctionExpression') {
    return true;
  }
  if (node.type === 'AssignmentExpression' && node.operator === '=' && isOwnMember(node.left)) {
    // A function that the instance holds does not run while the constructor does.
    return isFunction(strip(node.right)) || onlyFills(node.right);
  }
  if (node.type === 'CallExpression') {
    const parts = node.arguments.filter(
      argument => argument.type !== 'ThisExpression' || !isMarker(node.callee),
    );
    return (node.callee.type === 'Super' ? parts : [node.callee, ...parts]).every(part =>
      onlyFills(part),
    );
  }
  return childNodes(node).every(child => onlyFills(child));
}

/** In a constructor, a value is kept when it is written into the instance and nowhere else. */
const constructorKeeper: Keeper = {
  writes: isOwnMember,
  passes: () => false,
  returns: () => false,
  defines: () => false,
};

function keptParameters(fn: FunctionNode, scope: Scope): Map<number, Set<string>> {
  const kept = new Map<number, Set<string>>();
  if (scope.mentions('arguments').length > 0) {
    return kept;
  }
  for (const [index, param] of fn.params.entries()) {
    const reads = new Set<string>();
    if (
      param.type === 'Identifier' &&
      scope
        .mentions(param.name)
        .every(node => node === param || onlyKeeps(node, scope, constructorKeeper, reads))
    ) {
      kept.set(index, reads);
    }
  }
  return kept;
}

/**
 * The functions that the constructor names only as a default of a parameter that it keeps, as
 * `defaultFactory` in `constructor({ factory = defaultFactory }) { this.factory = factory; }`.
 */
export function keptDefaults(member: Node): Set<string> {
  const names = new Set<string>();
  const fn = member.type === 'MethodDefinition' ? member.value : undefined;
  if (fn === undefined || !isFunction(fn)) {
    return names;
  }
  const scope = new Scope(fn);
  for (const node of scope.nodes) {
    if (
      node.type === 'AssignmentPattern' &&
      node.left.type === 'Identifier' &&
      node.right.type === 'Identifier' &&
      scope.mentions(node.right.name).length === 1 &&
      scope
        .mentions(node.left.name)
        .every(item => item === node.left || onlyKeeps(item, scope, constructorKeeper, new Set()))
    ) {
      names.add(node.right.name);
    }
  }
  return names;
}

function gettersOf(node: ClassNode): Set<string> | undefined {
  const keys = new Set<string>();
  for (const member of node.body.body) {
    if (member.type === 'MethodDefinition' && member.kind === 'get') {
      const key = memberKey(member.key, member.computed);
      if (key === undefined) {
        return undefined;
      }
      keys.add(key);
    }
  }
  return keys;
}

/**
 * Whether the module declares a setter, which a write into an instance can run. The key `set` of an
 * object can be the setter of a property descriptor. A method `set` of a class is a plain method.
 */
export function hasSetter(body: readonly Node[]): boolean {
  const pending = [...body];
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    if (
      ((node.type === 'MethodDefinition' || node.type === 'Property') && node.kind === 'set') ||
      (node.type === 'Property' && staticKey(node.key, node.computed) === 'set') ||
      (node.type === 'Identifier' && node.name === '__defineSetter__')
    ) {
      return true;
    }
    pushChildNodes(pending, node);
  }
  return false;
}

/** Reads a lazy class whose constructor and fields only fill the instance. */
export function makerOf(node: ClassNode): Maker | undefined {
  const { superClass, body } = node;
  const getters = gettersOf(node);
  if (getters === undefined || (superClass !== null && superClass.type !== 'Identifier')) {
    return undefined;
  }
  let keeps = new Map<number, Set<string>>();
  for (const member of body.body) {
    if (member.type === 'PropertyDefinition' && !member.static && member.value !== null) {
      const value = strip(member.value);
      if (!isFunction(value) && !onlyFills(value)) {
        return undefined;
      }
    }
    if (member.type === 'MethodDefinition' && member.kind === 'constructor') {
      const fn = member.value;
      if (!isFunction(fn) || !childNodes(fn).every(child => onlyFills(child))) {
        return undefined;
      }
      keeps = keptParameters(fn, new Scope(fn));
    }
  }
  return { parent: superClass?.name, keeps, getters };
}
