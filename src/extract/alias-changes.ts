import type { Node } from 'oxc-parser';

import {
  childPlace,
  createOrder,
  noteChange,
  noteLet,
  noteWrite,
  reachedSources,
} from './alias-order.ts';
import type { Declaration, Order, Place } from './alias-order.ts';
import { childNodes, rootName, strip } from './ast.ts';
import {
  collectBlockNames,
  collectLexicalNames,
  functionTypes,
  patternNames,
} from './declarations.ts';
import { changedByMethod, isObjectWriter } from './writes.ts';

/** The names that each scope declares, innermost last. Frame 0 is the block being read. */
type Frames = readonly (readonly [number, ReadonlySet<string>])[];

type Found = {
  /** Each name that the code ever sets from other names, with those names: `const o = a || b`. */
  sources: Map<Declaration, Set<Declaration>>;
  /** The order of the writes, and the changes of objects: `o.x = 1`, `Object.assign(o, …)`. */
  order: Order;
};

/** How a value goes to a name: the value of a `let`, a plain `=`, or a write that may not run, as `||=`. */
type Mode = 'let' | 'set' | 'maybe';

const maybeOperators = new Set(['||=', '&&=', '??=']);

function resolve(frames: Frames, name: string): Declaration | undefined {
  for (let index = frames.length - 1; index >= 0; index -= 1) {
    const [id, names] = frames[index] ?? [0, new Set<string>()];
    if (names.has(name)) return `${id}:${name}`;
  }
  return undefined;
}

/** The names whose object a value may be: `a`, each side of `a || b`, `a ?? b` and `c ? a : b`. */
function sourceNames(value: Node, names: string[] = []): string[] {
  const inner = strip(value);
  if (inner.type === 'Identifier') {
    names.push(inner.name);
  } else if (inner.type === 'LogicalExpression') {
    sourceNames(inner.left, names);
    sourceNames(inner.right, names);
  } else if (inner.type === 'ConditionalExpression') {
    sourceNames(inner.consequent, names);
    sourceNames(inner.alternate, names);
  } else if (inner.type === 'SequenceExpression' && inner.expressions.length > 0) {
    sourceNames(inner.expressions.at(-1) as Node, names);
  }
  return names;
}

/** The roots of the members that a pattern writes, as in `[options.key] = list`. */
function patternMembers(pattern: Node | null | undefined, roots: string[] = []): string[] {
  if (pattern === null || pattern === undefined) return roots;
  if (pattern.type === 'MemberExpression') {
    const root = rootName(pattern);
    if (root !== undefined) roots.push(root);
  } else if (pattern.type === 'ObjectPattern') {
    for (const property of pattern.properties) {
      patternMembers(property.type === 'RestElement' ? property.argument : property.value, roots);
    }
  } else if (pattern.type === 'ArrayPattern') {
    for (const element of pattern.elements) patternMembers(element, roots);
  } else if (pattern.type === 'RestElement') {
    patternMembers(pattern.argument, roots);
  } else if (pattern.type === 'AssignmentPattern') {
    patternMembers(pattern.left, roots);
  }
  return roots;
}

/** The names whose object `node` changes in place. */
function changedRoots(node: Node): string[] {
  if (node.type === 'AssignmentExpression') return patternMembers(node.left);
  if (node.type === 'UpdateExpression') return patternMembers(node.argument);
  if (node.type === 'UnaryExpression' && node.operator === 'delete') {
    return patternMembers(node.argument);
  }
  if (node.type === 'CallExpression') {
    const [first] = node.arguments;
    const written =
      first !== undefined && first.type !== 'SpreadElement' && isObjectWriter(node.callee)
        ? rootName(strip(first))
        : undefined;
    const method = changedByMethod(node.callee);
    return [written, method].filter(root => root !== undefined);
  }
  return [];
}

/** The names that a node opens a scope for, or `undefined` when it opens none. */
function scopeNames(node: Node): string[] | undefined {
  if (functionTypes.has(node.type)) {
    const fn = node as Extract<Node, { params: unknown }> & { body: Node | null; id?: Node | null };
    const params = (fn.params as Node[]).flatMap(param => patternNames(param));
    const own =
      fn.id?.type === 'Identifier' && node.type !== 'FunctionDeclaration' ? [fn.id.name] : [];
    const body = fn.body?.type === 'BlockStatement' ? collectBlockNames(fn.body.body) : [];
    return [...params, ...own, ...body];
  }
  if (node.type === 'BlockStatement' || node.type === 'StaticBlock') {
    return collectLexicalNames(node.body);
  }
  if (
    node.type === 'ForStatement' ||
    node.type === 'ForInStatement' ||
    node.type === 'ForOfStatement'
  ) {
    const head = node.type === 'ForStatement' ? node.init : node.left;
    return head?.type === 'VariableDeclaration' && head.kind !== 'var'
      ? head.declarations.flatMap(declarator => patternNames(declarator.id))
      : [];
  }
  if (node.type === 'CatchClause') return patternNames(node.param);
  if (node.type === 'SwitchStatement') {
    return collectLexicalNames(node.cases.flatMap(switchCase => switchCase.consequent));
  }
  return undefined;
}

type Walk = { frames: Frames; place: Place };

function link(found: Found, at: Walk, alias: string, value: Node | null, mode: Mode): void {
  const from = resolve(at.frames, alias);
  if (from === undefined) return;
  const sources = (value === null ? [] : sourceNames(value)).flatMap(name => {
    const source = resolve(at.frames, name);
    return source === undefined || source === from ? [] : [source];
  });
  const ever = found.sources.get(from) ?? new Set();
  for (const source of sources) ever.add(source);
  found.sources.set(from, ever);
  if (mode === 'let') noteLet(found.order, from, at.place, sources);
  else noteWrite(found.order, from, { place: at.place, sources }, mode === 'set');
}

/** The new values that a node gives to names. */
function linkValues(node: Node, at: Walk, found: Found): void {
  if (node.type === 'VariableDeclaration') {
    for (const { id, init } of node.declarations) {
      if (id.type !== 'Identifier') continue;
      if (node.kind === 'let') link(found, at, id.name, init, 'let');
      else if (init !== null) link(found, at, id.name, init, 'set');
    }
  } else if (node.type === 'AssignmentExpression' && node.left.type === 'Identifier') {
    if (node.operator === '=') link(found, at, node.left.name, node.right, 'set');
    if (maybeOperators.has(node.operator)) link(found, at, node.left.name, node.right, 'maybe');
  }
}

function walk(node: Node, at: Walk, found: Found, next: { id: number }): void {
  const opened = scopeNames(node);
  let { frames } = at;
  if (opened !== undefined && opened.length > 0) {
    next.id += 1;
    frames = [...frames, [next.id, new Set(opened)]];
  }
  const here = { frames, place: at.place };
  linkValues(node, here, found);
  for (const root of changedRoots(node)) {
    const changed = resolve(frames, root);
    if (changed !== undefined) noteChange(found.order, changed, at.place);
  }
  const place = childPlace(node, at.place, next);
  for (const child of childNodes(node)) walk(child, { frames, place: place() }, found, next);
}

/** The names that the changes reach, going up from each changed name to the names it was set from. */
function climb(found: Found): Set<Declaration> {
  const reached = new Set<Declaration>();
  const climbed = new Set<Declaration>();
  const pending: Declaration[] = [];
  for (const change of found.order.changes) {
    const sources = reachedSources(found.order, change);
    reached.add(change.name);
    pending.push(...(sources ?? found.sources.get(change.name) ?? []));
  }
  for (let name = pending.pop(); name !== undefined; name = pending.pop()) {
    if (climbed.has(name)) continue;
    climbed.add(name);
    reached.add(name);
    pending.push(...(found.sources.get(name) ?? []));
  }
  return reached;
}

/**
 * The names of `declared`, the names of the block `statements`, whose object the code may change
 * through another name, as in `const o = options; o.key = undefined`. Each name is read by its
 * declaration, so a name that a nested scope declares again is another name. From a name whose
 * object changes, the change goes up to each name it was set from, and from those down to each name
 * set from them, but not up again: after `const o = a || b`, a change of `a` changes `o`, not `b`.
 * A new value of a name, as in `o = {}`, is not a change of the object it held. For a `let`, the
 * change goes up only to the names that it may hold at that point, see `reachedSources`.
 */
export function changedThroughAliases(
  statements: readonly Node[],
  declared: Iterable<string>,
): Set<string> {
  const found: Found = { sources: new Map(), order: createOrder() };
  const next = { id: 0 };
  const at: Walk = { frames: [[0, new Set(declared)]], place: { fn: 0, region: 0, loops: [] } };
  for (const statement of statements) walk(statement, at, found, next);
  const up = climb(found);
  const all = new Set(up);
  const pendingDown = [...up];
  for (let name = pendingDown.pop(); name !== undefined; name = pendingDown.pop()) {
    for (const [alias, sources] of found.sources) {
      if (sources.has(name) && !all.has(alias)) {
        all.add(alias);
        pendingDown.push(alias);
      }
    }
  }
  return new Set(
    [...all].flatMap(name => (name.startsWith('0:') ? [name.slice('0:'.length)] : [])),
  );
}
