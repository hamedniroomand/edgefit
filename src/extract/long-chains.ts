import { visitorKeys } from 'oxc-parser';
import type { Node } from 'oxc-parser';

import type { NodeOf } from './ast.ts';
import { restored } from './lowered-chains.ts';

type Chain = NodeOf<'BinaryExpression' | 'LogicalExpression'>;

/** The most operators that a chain may nest on its left side before it is split. */
const longest = 100;

/** No check reads the value of these, so they group in any order. A compare is not one of them. */
const arithmetic = new Set(['+', '-', '*', '/', '%', '|', '&', '^', '<<', '>>', '>>>']);

/** Whether `node` and `parent` are links of one chain. Operands of `&&`, `||` or `??` group in any way only with their own operator. */
function isLink(node: Node, parent: Node): boolean {
  if (parent.type === 'LogicalExpression') {
    return node.type === 'LogicalExpression' && node.operator === parent.operator;
  }
  return (
    parent.type === 'BinaryExpression' &&
    node.type === 'BinaryExpression' &&
    arithmetic.has(node.operator) &&
    arithmetic.has(parent.operator)
  );
}

/** The chain of `operands`, joined by `operators`, as a tree of the least depth. */
function joined(type: Chain['type'], operands: Node[], operators: Chain['operator'][]): Node {
  const build = (from: number, to: number): Node => {
    const [first, last] = [operands[from], operands[to]] as [Node, Node];
    if (from === to) return first;
    const middle = Math.floor((from + to) / 2);
    const left = build(from, middle);
    const right = build(middle + 1, to);
    const operator = operators[middle];
    return { type, operator, left, right, start: first.start, end: last.end } as Node;
  };
  return build(0, operands.length - 1);
}

/**
 * The parser nests the left side of each operator in the next, so a chain such as `a + b + …` is as
 * deep as it is long, and a walk of the tree can overflow the call stack. A long chain is split in
 * halves instead. The operands keep their order, so each is still read after those on its left, and
 * under the same checks. `parent` is the node above `node`: only the top of a chain is split.
 */
function splitLongChain(node: Node, parent: Node | undefined): Node {
  if (
    (node.type !== 'BinaryExpression' && node.type !== 'LogicalExpression') ||
    !isLink(node, node) ||
    (parent !== undefined && isLink(node, parent))
  ) {
    return node;
  }
  const operands: Node[] = [];
  const operators: Chain['operator'][] = [];
  let left: Node = node;
  while (isLink(left, node)) {
    const link = left as Chain;
    operands.push(link.right);
    operators.push(link.operator);
    left = link.left;
  }
  if (operators.length <= longest) {
    return node;
  }
  operands.push(left);
  return joined(node.type, operands.toReversed(), operators.toReversed());
}

/** A node of the tree, and where its parent holds it. */
type Place = { node: Node; holder: Record<string, unknown>; key: string | number };

const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && 'type' in value;

/** Adds the places of the children of `node`, the last first, so the first is taken first. */
function addPlaces(node: Node, places: Place[]): void {
  const record = node as unknown as Record<string, unknown>;
  const keys = visitorKeys[node.type] ?? [];
  for (let at = keys.length - 1; at >= 0; at -= 1) {
    const key = keys[at] ?? '';
    const value = record[key];
    if (Array.isArray(value)) {
      const holder = value as unknown as Record<string, unknown>;
      for (let index = value.length - 1; index >= 0; index -= 1) {
        const item: unknown = value[index];
        if (isNode(item)) places.push({ node: item, holder, key: index });
      }
    } else if (isNode(value)) {
      places.push({ node: value, holder: record, key });
    }
  }
}

/**
 * Restores each `V?.y`, `V ?? y` and `delete V?.y` that TypeScript, Babel or esbuild compiled for a target older
 * than ES2020, in place, so the walk reads the source form, and splits each long chain of
 * operators. Children first, so that nested chains compose. The walk keeps its own stack, so a deep
 * tree does not overflow the call stack. `root` itself is not replaced.
 */
export function restoreChains(root: Node): void {
  const ancestors: Node[] = [root];
  const places: Place[] = [];
  addPlaces(root, places);
  for (let place = places.at(-1); place !== undefined; place = places.at(-1)) {
    const { node, holder, key } = place;
    // The second time at a node, its children are done.
    if (ancestors.at(-1) === node) {
      places.pop();
      ancestors.pop();
      holder[key] = splitLongChain(restored(node, ancestors) ?? node, ancestors.at(-1));
    } else {
      ancestors.push(node);
      addPlaces(node, places);
    }
  }
}
