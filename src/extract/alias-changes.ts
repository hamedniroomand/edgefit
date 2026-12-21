import type { Node } from 'oxc-parser';

import { childNodes, rootName, strip } from './ast.ts';
import {
  collectBlockNames,
  collectLexicalNames,
  functionTypes,
  patternNames,
} from './declarations.ts';
import { changedByMethod, isObjectWriter } from './writes.ts';

/** One declaration of a name: the frame that declares it and the name. */
type Declaration = `${number}:${string}`;

/** The names that each scope declares, innermost last. Frame 0 is the block being read. */
type Frames = readonly (readonly [number, ReadonlySet<string>])[];

type Found = {
  /** Each name that the code sets from other names, with those names: `const o = a || b`. */
  sources: Map<Declaration, Set<Declaration>>;
  /** The names whose object the code changes: `o.x = 1`, `delete o.x`, `Object.assign(o, …)`. */
  changed: Set<Declaration>;
};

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

function link(found: Found, frames: Frames, alias: string, value: Node): void {
  const from = resolve(frames, alias);
  if (from === undefined) return;
  for (const name of sourceNames(value)) {
    const source = resolve(frames, name);
    if (source !== undefined && source !== from) {
      const sources = found.sources.get(from) ?? new Set();
      sources.add(source);
      found.sources.set(from, sources);
    }
  }
}

function walk(node: Node, frames: Frames, found: Found, next: { id: number }): void {
  const opened = scopeNames(node);
  let inner = frames;
  if (opened !== undefined && opened.length > 0) {
    next.id += 1;
    inner = [...frames, [next.id, new Set(opened)]];
  }
  if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && node.init !== null) {
    link(found, inner, node.id.name, node.init);
  } else if (
    node.type === 'AssignmentExpression' &&
    node.operator === '=' &&
    node.left.type === 'Identifier'
  ) {
    link(found, inner, node.left.name, node.right);
  }
  for (const root of changedRoots(node)) {
    const changed = resolve(inner, root);
    if (changed !== undefined) found.changed.add(changed);
  }
  for (const child of childNodes(node)) walk(child, inner, found, next);
}

/**
 * The names of `declared`, the names of the block `statements`, whose object the code may change
 * through another name, as in `const o = options; o.key = undefined`. Each name is read by its
 * declaration, so a name that a nested scope declares again is another name. From a name whose
 * object changes, the change goes up to each name it was set from, and from those down to each name
 * set from them, but not up again: after `const o = a || b`, a change of `a` changes `o`, not `b`.
 * A new value of a name, as in `o = {}`, is not a change of the object it held.
 */
export function changedThroughAliases(
  statements: readonly Node[],
  declared: Iterable<string>,
): Set<string> {
  const found: Found = { sources: new Map(), changed: new Set() };
  const frames: Frames = [[0, new Set(declared)]];
  const next = { id: 0 };
  for (const statement of statements) walk(statement, frames, found, next);
  const up = new Set<Declaration>();
  const pendingUp = [...found.changed];
  for (let name = pendingUp.pop(); name !== undefined; name = pendingUp.pop()) {
    if (up.has(name)) continue;
    up.add(name);
    pendingUp.push(...(found.sources.get(name) ?? []));
  }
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
