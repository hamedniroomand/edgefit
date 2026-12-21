import type { Node } from 'oxc-parser';

import { memberPath } from '@/data/compat-index.ts';
import { pushChildNodes, staticKey, strip } from '@/extract/ast.ts';
import type { NodeOf } from '@/extract/ast.ts';
import { resolveBinding } from '@/extract/bindings.ts';
import type { VisitContext } from '@/extract/context.ts';
import { displayRef, extendedReason, memberRef } from '@/extract/refs.ts';
import { declaringScope, isTracked } from '@/extract/scope.ts';
import type { Scope } from '@/extract/scope.ts';
import type { ApiRef } from '@/types.ts';

/**
 * Visits the parent of `class X extends parent` or `util.inherits(X, parent)`. A class that
 * inherits from a Node.js class uses the class and its instance members, not the whole module.
 * The instance members are the ones under `prototype`, so only a missing one is reported.
 * A static member that a class inherits is credited where the code reads it, see `bindSubclass`.
 */
export function visitParentClass(parent: Node, context: VisitContext): void {
  const binding = resolveBinding(parent, context);
  if (!isTracked(binding) || binding.ref.module === '*globals*') {
    context.visit(parent);
    return;
  }
  context.visitBound(parent);
  context.collector.dynamic(
    memberRef(binding.ref, 'prototype'),
    displayRef(binding.ref),
    extendedReason,
    parent.start,
  );
}

/** `util.inherits(Child, Parent)` makes `Parent` the parent class of `Child`. */
export function visitInherits(node: NodeOf<'CallExpression'>, context: VisitContext): boolean {
  const callee = resolveBinding(node.callee, context);
  const [child, parent, ...rest] = node.arguments;
  if (
    !isTracked(callee) ||
    callee.ref.module !== 'util' ||
    memberPath(callee.ref).join('.') !== 'inherits' ||
    child === undefined ||
    parent === undefined ||
    parent.type === 'SpreadElement'
  ) {
    return false;
  }
  context.visit(node.callee);
  context.visitAll([child]);
  visitParentClass(parent, context);
  context.visitAll(rest);
  return true;
}

/**
 * A class that extends a tracked class, which it inherits the static members of. `own` lists the
 * static members that the file gives the class itself, see `ownStatics`.
 */
type Subclass = { parent: ApiRef; own: ReadonlySet<string> };

/** The class names of each scope that extend a tracked class. */
const subclasses = new WeakMap<Scope, Map<string, Subclass>>();

/** The tracked class that a class name extends, unless a nearer declaration of the name shadows it. */
function lookupSubclass(scope: Scope | undefined, name: string): Subclass | undefined {
  for (let current = scope; current !== undefined; current = current.parent) {
    if (current.names.has(name)) return subclasses.get(current)?.get(name);
  }
  return undefined;
}

/** The statements of the file, where any code can add a static member to a class. */
function fileBody(scope: Scope): readonly Node[] {
  let root = scope;
  while (root.parent !== undefined) root = root.parent;
  return root.body ?? [];
}

/** Whether a call can change `name` as a whole, such as `Object.assign(name, …)` or `Reflect.set(name, …)`. */
function changesClass(node: NodeOf<'CallExpression'>, name: string): boolean {
  const callee = strip(node.callee);
  const [first] = node.arguments;
  return (
    callee.type === 'MemberExpression' &&
    callee.object.type === 'Identifier' &&
    (callee.object.name === 'Object' || callee.object.name === 'Reflect') &&
    first?.type === 'Identifier' &&
    first.name === name
  );
}

/**
 * The static members that the file gives the class `name` itself: those of its body, and each
 * `name.key = value` of the file. `undefined` when the file can give it a member that has no
 * name edgefit reads: a computed key, a static block, or a call such as `Object.assign(name, …)`.
 * A write to another name with the same spelling counts too, so the list can only be too long.
 */
function ownStatics(
  node: NodeOf<'ClassDeclaration' | 'ClassExpression'>,
  name: string,
  body: readonly Node[],
): Set<string> | undefined {
  const own = new Set<string>();
  for (const element of node.body.body) {
    if (element.type === 'StaticBlock') return undefined;
    if (element.type === 'TSIndexSignature' || !element.static) continue;
    const key = staticKey(element.key, element.computed);
    if (key === undefined) return undefined;
    own.add(key);
  }
  const pending = [...body];
  for (let current = pending.pop(); current !== undefined; current = pending.pop()) {
    if (current.type === 'CallExpression' && changesClass(current, name)) return undefined;
    const target = current.type === 'AssignmentExpression' ? strip(current.left) : undefined;
    if (
      target?.type === 'MemberExpression' &&
      target.object.type === 'Identifier' &&
      target.object.name === name
    ) {
      const key = staticKey(target.property, target.computed);
      if (key === undefined) return undefined;
      own.add(key);
    }
    pushChildNodes(pending, current);
  }
  return own;
}

/** The name that holds a class: its own name, or the `const` it is the value of. */
function className(
  node: NodeOf<'ClassDeclaration' | 'ClassExpression'>,
  context: VisitContext,
): string | undefined {
  if (node.type === 'ClassDeclaration') return node.id?.name;
  const [declarator, declaration] = context.ancestors();
  return declarator?.type === 'VariableDeclarator' &&
    declarator.init === node &&
    declarator.id.type === 'Identifier' &&
    declaration?.type === 'VariableDeclaration' &&
    declaration.kind === 'const'
    ? declarator.id.name
    : undefined;
}

/**
 * Records that a class extends a tracked class, as in `class Link extends URL {}`, so that a read
 * of a static member it inherits, such as `Link.createObjectURL`, is a read of `URL.createObjectURL`.
 * `util.inherits` does not count: it links the prototypes only, so the child inherits no static member.
 */
export function bindSubclass(
  node: NodeOf<'ClassDeclaration' | 'ClassExpression'>,
  context: VisitContext,
): void {
  const parent = node.superClass === null ? undefined : resolveBinding(node.superClass, context);
  const name = className(node, context);
  if (!isTracked(parent) || parent.members !== undefined || name === undefined) {
    return;
  }
  const own = ownStatics(node, name, fileBody(context.scope));
  if (own !== undefined) {
    const scope = declaringScope(context.scope, name);
    const names = subclasses.get(scope) ?? new Map<string, Subclass>();
    names.set(name, { parent: parent.ref, own });
    subclasses.set(scope, names);
  }
}

/**
 * A read of `name.key`, where `name` is a class that extends a tracked class and `key` is a static
 * member that the class does not have itself, is a read of the member of the parent class.
 */
export function visitInheritedStatic(node: NodeOf<'Identifier'>, context: VisitContext): void {
  const subclass = lookupSubclass(context.scope, node.name);
  const member = context.parent();
  if (subclass === undefined || member?.type !== 'MemberExpression' || member.object !== node) {
    return;
  }
  const key = staticKey(member.property, member.computed);
  if (key !== undefined && key !== 'prototype' && !subclass.own.has(key)) {
    context.useRef(subclass.parent, node.start, false);
  }
}
