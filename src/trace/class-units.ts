import type { Node } from 'oxc-parser';

import { childNodes, isFunction } from '@/extract/ast.ts';
import type { NodeOf } from '@/extract/ast.ts';

import { isLazyClass, mentionsIn } from './builder.ts';
import type { ShapeBuilder } from './builder.ts';
import { fillsInstance, keptDefaults, makerOf } from './makers.ts';
import type { Maker } from './makers.ts';

type ClassNode = NodeOf<'ClassDeclaration' | 'ClassExpression'>;

/** Whether the code uses `this` or `super`, which stand for the class in a static member. A function other than an arrow has its own. */
function usesClassThis(node: Node): boolean {
  if (node.type === 'ThisExpression' || node.type === 'Super') {
    return true;
  }
  const own = isFunction(node) && node.type !== 'ArrowFunctionExpression';
  return !own && childNodes(node).some(child => usesClassThis(child));
}

/** The static blocks and the static fields of a class. They run when the class is defined. */
function staticParts(node: ClassNode): Node[] {
  return node.body.body.filter(
    member =>
      member.type === 'StaticBlock' ||
      (member.type === 'PropertyDefinition' && member.static && !member.computed),
  );
}

/** The mention of a class that is only made, as `new Name()` whose instance nothing uses yet. */
export const makeKey = (name: string): string => `new:${name}`;

/** The class of a mention that `makeKey` gives. */
export function madeName(mention: string): string | undefined {
  return mention.startsWith('new:') ? mention.slice('new:'.length) : undefined;
}

type Kind = 'static' | 'make' | 'rest';
type Piece = { kind: Kind; start: number; end: number; members: Node[] };

/** Splits the source of the class at its members. Neighbors of one kind share a piece. The last piece is of the kind `rest`. */
function piecesOf(node: ClassNode, kindOf: (member: Node) => Kind, head: Kind): Piece[] {
  const pieces: Piece[] = [{ kind: head, start: node.start, end: node.body.start, members: [] }];
  const add = (kind: Kind, end: number, member?: Node): void => {
    let last = pieces.at(-1);
    if (last?.kind !== kind) {
      last = { kind, start: last?.end ?? node.start, end, members: [] };
      pieces.push(last);
    }
    last.end = end;
    last.members.push(...(member === undefined ? [] : [member]));
  };
  for (const member of node.body.body) {
    add(kindOf(member), member.end, member);
  }
  add('rest', node.end);
  return pieces;
}

/** What `new Name()` mentions: the fields and the constructor, without the functions that it only keeps, and the class that it extends. */
function madeMentions(members: Node[], maker: Maker): Set<string> {
  const mentions = new Set<string>();
  for (const member of members) {
    const kept = keptDefaults(member);
    for (const name of mentionsIn(member)) {
      if (!kept.has(name)) {
        mentions.add(name);
      }
    }
  }
  if (maker.parent !== undefined) {
    mentions.add(makeKey(maker.parent));
  }
  return mentions;
}

/**
 * Files a class declaration. A lazy class waits to be used. When only static blocks and static
 * fields make the class run code, they are units of their own that count when the module loads,
 * and the rest of the class waits to be used. A static part that uses the class, also through
 * `this`, keeps the whole class.
 *
 * In CommonJS, a class whose constructor only fills the instance gets units for what `new Name()`
 * runs, apart from the methods.
 */
export function addClass(builder: ShapeBuilder, node: ClassNode, name: string | undefined): void {
  const { commonJs, declared, makers } = builder.shape;
  const parts = staticParts(node);
  const rest = {
    ...node,
    body: { ...node.body, body: node.body.body.filter(member => !parts.includes(member)) },
  } as ClassNode;
  const waits = name !== undefined && !parts.some(part => usesClassThis(part)) && isLazyClass(rest);
  const maker = waits && commonJs ? makerOf(rest) : undefined;
  if (!waits || (parts.length === 0 && maker === undefined)) {
    builder.unit(node, waits ? name : undefined);
    return;
  }
  // One piece holds what all of the class mentions. The others only cover their source.
  const mentions = builder.withThis(rest);
  if (maker !== undefined) {
    makers.set(name, maker);
    mentions.add(makeKey(name));
  }
  const kindOf = (member: Node): Kind =>
    parts.includes(member)
      ? 'static'
      : maker !== undefined && fillsInstance(member)
        ? 'make'
        : 'rest';
  for (const piece of piecesOf(node, kindOf, maker?.parent === undefined ? 'rest' : 'make')) {
    if (piece.kind === 'static') {
      const run = piece.members.flatMap(member => [...mentionsIn(member)]);
      builder.span(piece.start, piece.end, undefined, new Set(run));
    } else if (piece.kind === 'make' && maker !== undefined) {
      builder.span(piece.start, piece.end, makeKey(name), madeMentions(piece.members, maker));
    } else {
      builder.span(piece.start, piece.end, name, new Set());
    }
  }
  for (const mention of mentions) {
    declared.get(name)?.at(-1)?.mentions.add(mention);
  }
}
