import type { Node } from 'oxc-parser';

import { functionTypes } from './declarations.ts';

/** One declaration of a name: the frame that declares it and the name. */
export type Declaration = `${number}:${string}`;

/**
 * Where a node runs. `fn` is the function, `region` the code that runs whenever the code before
 * it in the same region ran, and `loops` the loops of the function around the node.
 */
export type Place = { fn: number; region: number; loops: readonly number[] };

type Write = { place: Place; sources: readonly Declaration[] };
type Change = { name: Declaration; place: Place; held: readonly Declaration[] | undefined };

/** What the walk learns of the order of the code, for each `let`. */
export type Order = {
  /** The place of each `let` declaration. */
  lets: Map<Declaration, Place>;
  /** The names that each `let` may hold at this point of the walk. */
  current: Map<Declaration, Set<Declaration>>;
  /** Each write of a new value to a name, with the names it is set from. */
  writes: Map<Declaration, Write[]>;
  changes: Change[];
};

export function createOrder(): Order {
  return { lets: new Map(), current: new Map(), writes: new Map(), changes: [] };
}

/** The nodes whose children run whenever they run, one after the other. */
const straight = new Set([
  'BlockStatement',
  'ExportDefaultDeclaration',
  'ExportNamedDeclaration',
  'ExpressionStatement',
  'ParenthesizedExpression',
  'SequenceExpression',
  'VariableDeclaration',
  'VariableDeclarator',
]);

const loopTypes = new Set([
  'DoWhileStatement',
  'ForInStatement',
  'ForOfStatement',
  'ForStatement',
  'WhileStatement',
]);

/** A function, a class field and a static block run at another time than the code around them. */
const ownTime = new Set([
  ...functionTypes,
  'AccessorProperty',
  'PropertyDefinition',
  'StaticBlock',
]);

/**
 * The place of each child of `node`. A child of a node that may skip it, run it again or run it
 * later, such as an `if`, a loop, a `try`, a `&&` or a function, starts a region of its own.
 */
export function childPlace(node: Node, place: Place, next: { id: number }): () => Place {
  if (ownTime.has(node.type)) {
    next.id += 1;
    const own: Place = { fn: next.id, region: next.id, loops: [] };
    return () => own;
  }
  if (straight.has(node.type) || (node.type === 'AssignmentExpression' && node.operator === '=')) {
    return () => place;
  }
  const loops = loopTypes.has(node.type) ? [...place.loops, (next.id += 1)] : place.loops;
  return () => {
    next.id += 1;
    return { fn: place.fn, region: next.id, loops };
  };
}

export function noteLet(
  order: Order,
  name: Declaration,
  place: Place,
  sources: readonly Declaration[],
): void {
  order.lets.set(name, place);
  order.current.set(name, new Set(sources));
}

/**
 * A new value of a name. A plain `=` in the region and the function of its `let` replaces what the
 * name held; any other write may not run, so the name may still hold what it held.
 */
export function noteWrite(order: Order, name: Declaration, write: Write, replaces: boolean): void {
  const writes = order.writes.get(name) ?? [];
  writes.push(write);
  order.writes.set(name, writes);
  const own = order.lets.get(name);
  const current = order.current.get(name);
  if (replaces && own?.fn === write.place.fn && own.region === write.place.region) {
    order.current.set(name, new Set(write.sources));
  } else {
    for (const source of write.sources) current?.add(source);
  }
}

/** A change of the object of a name: in the function of its `let`, it reaches what the name holds now. */
export function noteChange(order: Order, name: Declaration, place: Place): void {
  const own = order.lets.get(name);
  const held = own?.fn === place.fn ? [...(order.current.get(name) ?? [])] : undefined;
  order.changes.push({ name, place, held });
}

/**
 * The names whose object a change may reach, besides the changed name, or `undefined` when the
 * order of the code does not tell and each name it was ever set from counts. That is so when a
 * function other than the one of its `let` writes the name, since it can run at any time. A write
 * in a loop around the change, but not around the `let`, can run before it in a later turn.
 */
export function reachedSources(order: Order, change: Change): Declaration[] | undefined {
  const own = order.lets.get(change.name);
  const writes = order.writes.get(change.name) ?? [];
  if (change.held === undefined || own === undefined) return undefined;
  if (writes.some(write => write.place.fn !== own.fn)) return undefined;
  const loops = new Set(change.place.loops.filter(loop => !own.loops.includes(loop)));
  const looped = writes.filter(write => write.place.loops.some(loop => loops.has(loop)));
  return [...change.held, ...looped.flatMap(write => write.sources)];
}
