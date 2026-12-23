import type { Node } from 'oxc-parser';

import { childNodes, isFunction, staticKey, strip, unwrap } from '@/extract/ast.ts';

import { isName } from './cjs-forms.ts';

/** What the code around a value does with it, where that is not the same for each use. */
export interface Keeper {
  /** The value is written into the name or the member. Says whether that only keeps it. */
  writes: (target: Node) => boolean;
  /** The value is an argument of a call or of `new`. */
  passes: (call: Node, index: number) => boolean;
  /** The function returns the value. */
  returns: () => boolean;
  /** The value is the `value` of a descriptor, the argument of the call. */
  defines: (call: Node) => boolean;
}

/** The code of one function or statement, with the parent of each node. */
export class Scope {
  readonly #parents = new Map<Node, Node>();
  readonly #root: Node;

  public constructor(root: Node) {
    this.#root = root;
    const pending = [root];
    for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
      for (const child of childNodes(node)) {
        this.#parents.set(child, node);
        pending.push(child);
      }
    }
  }

  public get nodes(): Node[] {
    return [this.#root, ...this.#parents.keys()];
  }

  /** The node around `node`, without the wrappers that pass a value through. */
  public outer(node: Node): { parent: Node | undefined; inner: Node } {
    let inner = node;
    let parent = this.#parents.get(inner);
    while (parent !== undefined && unwrap(parent) === inner && parent.type !== 'AwaitExpression') {
      inner = parent;
      parent = this.#parents.get(inner);
    }
    return { parent, inner };
  }

  /** The outermost function around the node that the code holds, which does not run with it. */
  public holder(node: Node): Node | undefined {
    let holder: Node | undefined;
    for (let at: Node | undefined = node; at !== undefined; at = this.#parents.get(at)) {
      if (at !== this.#root && isFunction(at)) {
        holder = at;
      }
    }
    return holder;
  }

  /** Every mention of the name, without the keys and the properties that are spelled the same. */
  public mentions(name: string): Node[] {
    return this.nodes.filter(node => {
      const parent = this.#parents.get(node);
      if (!isName(node, name)) {
        return false;
      }
      if (parent?.type === 'MemberExpression') {
        return parent.computed || parent.object === node;
      }
      return !(
        (parent?.type === 'Property' ||
          parent?.type === 'MethodDefinition' ||
          parent?.type === 'PropertyDefinition') &&
        parent.key === node &&
        !parent.computed &&
        parent.value !== node
      );
    });
  }
}

/** The key of `a.key`, or `[name]` for `a[name]`. `undefined` for any other key. */
export function memberKey(key: Node, computed: boolean): string | undefined {
  return computed && key.type === 'Identifier' ? `[${key.name}]` : staticKey(key, computed);
}

function isNullish(node: Node): boolean {
  const inner = strip(node);
  return isName(inner, 'undefined') || (inner.type === 'Literal' && inner.value === null);
}

const testOperators = new Set(['typeof', '!', 'void']);
const strictOperators = new Set(['===', '!==']);
const looseOperators = new Set(['==', '!=']);

/** Whether the parent only tests the value, which runs no method of it. */
function isTested(parent: Node, node: Node): boolean {
  if (parent.type === 'UnaryExpression') {
    return testOperators.has(parent.operator);
  }
  if (parent.type === 'BinaryExpression') {
    const other = parent.left === node ? parent.right : parent.left;
    return (
      strictOperators.has(parent.operator) ||
      (looseOperators.has(parent.operator) && isNullish(other)) ||
      (parent.operator === 'instanceof' && parent.left === node)
    );
  }
  return (
    parent.type === 'ExpressionStatement' ||
    ((parent.type === 'IfStatement' || parent.type === 'ConditionalExpression') &&
      parent.test === node)
  );
}

/**
 * Whether the code only keeps the value: it tests it, writes it, or passes it on to code that
 * keeps it. No method of the value runs, and no function that it is. The keys that the code reads
 * from the value go to `reads`, because a getter can give them.
 */
export function onlyKeeps(value: Node, scope: Scope, keeper: Keeper, reads: Set<string>): boolean {
  if (scope.holder(value) !== undefined) {
    return false;
  }
  const { parent, inner } = scope.outer(value);
  if (parent === undefined) {
    return false;
  }
  if (isTested(parent, inner)) {
    return true;
  }
  const again = (node: Node): boolean => onlyKeeps(node, scope, keeper, reads);
  if (parent.type === 'LogicalExpression' || parent.type === 'ConditionalExpression') {
    return again(parent);
  }
  if (parent.type === 'MemberExpression') {
    const key = memberKey(parent.property, parent.computed);
    if (parent.object !== inner || key === undefined) {
      return false;
    }
    reads.add(key);
    return onlyReads(parent, scope);
  }
  if (parent.type === 'AssignmentExpression') {
    return (
      parent.right === inner &&
      parent.operator === '=' &&
      keeper.writes(parent.left) &&
      again(parent)
    );
  }
  if (parent.type === 'VariableDeclarator') {
    const { id } = parent;
    return (
      id.type === 'Identifier' && scope.mentions(id.name).every(node => node === id || again(node))
    );
  }
  return isHandedOn(parent, inner, scope, keeper);
}

/** Whether the value goes to a descriptor, to a call or to the caller, and is kept there. */
function isHandedOn(parent: Node, value: Node, scope: Scope, keeper: Keeper): boolean {
  if (parent.type === 'CallExpression' || parent.type === 'NewExpression') {
    const index = parent.arguments.findIndex(argument => argument === value);
    return index >= 0 && keeper.passes(parent, index);
  }
  if (parent.type === 'Property') {
    return keepsInDescriptor(parent, value, scope, keeper);
  }
  return parent.type === 'ReturnStatement' && keeper.returns();
}

/** Whether a member that is read is only tested, or written into `this`. */
function onlyReads(member: Node, scope: Scope): boolean {
  const { parent, inner } = scope.outer(member);
  return (
    parent !== undefined &&
    (isTested(parent, inner) ||
      (parent.type === 'AssignmentExpression' &&
        parent.operator === '=' &&
        parent.right === inner &&
        isOwnMember(parent.left) &&
        scope.outer(parent).parent?.type === 'ExpressionStatement'))
  );
}

/** `this.name`, `this[name]` or `this.#name`. */
export function isOwnMember(node: Node): boolean {
  const target = strip(node);
  return (
    target.type === 'MemberExpression' &&
    strip(target.object).type === 'ThisExpression' &&
    (!target.computed || memberKey(target.property, true) !== undefined)
  );
}

/** `{ value: kept, writable: true }` as the last argument of a call. */
function keepsInDescriptor(property: Node, value: Node, scope: Scope, keeper: Keeper): boolean {
  if (
    property.type !== 'Property' ||
    property.value !== value ||
    staticKey(property.key, property.computed) !== 'value'
  ) {
    return false;
  }
  const object = scope.outer(property).parent;
  const call = object === undefined ? undefined : scope.outer(object).parent;
  return (
    call?.type === 'CallExpression' &&
    call.arguments.length === 3 &&
    call.arguments[2] === object &&
    scope.outer(call).parent?.type === 'ExpressionStatement' &&
    keeper.defines(call)
  );
}
