import type { Node } from 'oxc-parser';

import { childNodes, isFunction } from '@/extract/ast.ts';
import type { NodeOf } from '@/extract/ast.ts';

import { isLazyClass, mentionsIn } from './builder.ts';
import type { ShapeBuilder } from './builder.ts';
import { thisReads } from './this-reads.ts';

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

/**
 * Files a class declaration. A lazy class waits to be used. When only static blocks and static
 * fields make the class run code, they are units of their own that count when the module loads,
 * and the rest of the class waits to be used. A static part that uses the class, also through
 * `this`, keeps the whole class.
 */
export function addClass(builder: ShapeBuilder, node: ClassNode, name: string | undefined): void {
  const parts = staticParts(node);
  if (name === undefined || parts.length === 0 || parts.some(part => usesClassThis(part))) {
    builder.unit(node, isLazyClass(node) ? name : undefined);
    return;
  }
  const rest = {
    ...node,
    body: { ...node.body, body: node.body.body.filter(member => !parts.includes(member)) },
  } as ClassNode;
  if (!isLazyClass(rest)) {
    builder.unit(node);
    return;
  }
  // The first piece holds what all of the class mentions. The others only cover their source.
  let mentions = mentionsIn(rest);
  if (builder.shape.commonJs) {
    mentions = new Set([...mentions, ...thisReads(rest)]);
  }
  let { start } = node;
  for (const part of parts) {
    builder.span(start, part.start, name, mentions);
    builder.span(part.start, part.end, undefined, mentionsIn(part));
    mentions = new Set();
    start = part.end;
  }
  builder.span(start, node.end, name, mentions);
}
