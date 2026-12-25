import { visitorKeys } from 'oxc-parser';
import type { Node } from 'oxc-parser';

import { isTypeOnly, staticKey } from './ast.ts';
import { collectBlockNames, collectLexicalNames, patternNames } from './declarations.ts';

type Primitive = string | number | boolean | null;

interface Defines {
  /** The value by the dotted name, such as `process.env.DEBUG`. */
  values: ReadonlyMap<string, Primitive>;
  /** The first part of each name. */
  roots: ReadonlySet<string>;
}

/**
 * The names whose value is a boolean, a number, a string or `null`. esbuild also takes another
 * name or an object, which the code then reads at run time, so those stay as they are written.
 */
function definesOf(define: Readonly<Record<string, string>>): Defines {
  const values = new Map<string, Primitive>();
  for (const [name, text] of Object.entries(define)) {
    try {
      const value: unknown = JSON.parse(text);
      if (value === null || typeof value !== 'object') {
        values.set(name, value as Primitive);
      }
    } catch {
      // Not JSON: an identifier such as `globalThis`.
    }
  }
  return { values, roots: new Set([...values.keys()].map(name => name.split('.')[0] ?? name)) };
}

/** `a.b` for the expression `a.b` or `a['b']`, when `a` is a free name. */
function freeName(node: Node, shadowed: ReadonlySet<string>): string | undefined {
  if (node.type === 'Identifier') {
    return shadowed.has(node.name) ? undefined : node.name;
  }
  if (node.type === 'MetaProperty') {
    return `${node.meta.name}.${node.property.name}`;
  }
  if (node.type !== 'MemberExpression') {
    return undefined;
  }
  const object = freeName(node.object, shadowed);
  const key = staticKey(node.property, node.computed);
  return object === undefined || key === undefined ? undefined : `${object}.${key}`;
}

/** The names that an import declares. A type import declares no value. */
function importedNames(statement: Node): string[] {
  if (statement.type !== 'ImportDeclaration' || statement.importKind === 'type') {
    return [];
  }
  return statement.specifiers.flatMap(specifier =>
    specifier.type === 'ImportSpecifier' && specifier.importKind === 'type'
      ? []
      : [specifier.local.name],
  );
}

/** `declare const DEBUG: boolean` only tells the type checker about a name, so it stays free. */
function blockNames(statements: readonly Node[]): string[] {
  const values = statements.filter(statement => !isTypeOnly(statement));
  return [...collectBlockNames(values), ...values.flatMap(statement => importedNames(statement))];
}

/** The parameters of a function, its name, and what its body declares with `var` or at the top. */
function functionNames(node: Node): string[] {
  if (
    node.type !== 'FunctionDeclaration' &&
    node.type !== 'FunctionExpression' &&
    node.type !== 'ArrowFunctionExpression'
  ) {
    return [];
  }
  const own = 'id' in node && node.id ? [node.id.name] : [];
  const body = node.body?.type === 'BlockStatement' ? blockNames(node.body.body) : [];
  return [...own, ...node.params.flatMap(param => patternNames(param)), ...body];
}

/** The names that the head of a loop, a `catch` or a class expression declares. */
function headNames(node: Node): string[] {
  if (node.type === 'CatchClause') {
    return patternNames(node.param);
  }
  if (node.type === 'ClassExpression') {
    return node.id === null ? [] : [node.id.name];
  }
  if (
    node.type !== 'ForStatement' &&
    node.type !== 'ForInStatement' &&
    node.type !== 'ForOfStatement'
  ) {
    return [];
  }
  const head = node.type === 'ForStatement' ? node.init : node.left;
  return head?.type === 'VariableDeclaration'
    ? head.declarations.flatMap(declarator => patternNames(declarator.id))
    : [];
}

/** The names that are declared for the code inside `node`. */
function declaredIn(node: Node): string[] {
  if (node.type === 'Program' || node.type === 'StaticBlock' || node.type === 'TSModuleBlock') {
    return blockNames(node.body as Node[]);
  }
  if (node.type === 'BlockStatement') {
    return collectLexicalNames(node.body);
  }
  if (node.type === 'SwitchStatement') {
    return collectLexicalNames(node.cases.flatMap(item => item.consequent));
  }
  return [...functionNames(node), ...headNames(node)];
}

// The children that are no read of a value: a key, a label, or a target that the code writes.
const notReads = new Set([
  'ArrayPattern.elements',
  'AssignmentExpression.left',
  'AssignmentPattern.left',
  'BreakStatement.label',
  'ContinueStatement.label',
  'ForInStatement.left',
  'ForOfStatement.left',
  'LabeledStatement.label',
  'RestElement.argument',
  'TSEnumMember.id',
  'UpdateExpression.argument',
]);
const keyed = new Set(['Property', 'PropertyDefinition', 'MethodDefinition', 'AccessorProperty']);
// Every name in these is a name of the module, not a read.
const skipped = new Set([
  'ImportDeclaration',
  'ExportAllDeclaration',
  'ExportSpecifier',
  'MetaProperty',
]);

function isRead(parent: Node, key: string): boolean {
  if (parent.type === 'MemberExpression' && key === 'property') {
    return parent.computed;
  }
  if (keyed.has(parent.type) && key === 'key') {
    return 'computed' in parent && parent.computed === true;
  }
  return !notReads.has(`${parent.type}.${key}`);
}

function literal(value: Primitive, { start, end }: Node): Node {
  return { type: 'Literal', value, raw: JSON.stringify(value), start, end } as unknown as Node;
}

/** A node to visit, with the names of `Defines.roots` that the code around it declares. */
interface Visit {
  node: Node;
  outer: ReadonlySet<string>;
}

/** Replaces the names among the children of `node`, and returns the children to visit next. */
function replaceIn({ node, outer }: Visit, defines: Defines): Visit[] {
  if (skipped.has(node.type) || isTypeOnly(node)) {
    return [];
  }
  const own = declaredIn(node).filter(declared => defines.roots.has(declared));
  const shadowed = own.length === 0 ? outer : new Set([...outer, ...own]);
  const visits: Visit[] = [];
  const next = (child: unknown, key: string): unknown => {
    if (typeof child !== 'object' || child === null) {
      return child;
    }
    const name = isRead(node, key) ? freeName(child as Node, shadowed) : undefined;
    if (name !== undefined && defines.values.has(name)) {
      return literal(defines.values.get(name) ?? null, child as Node);
    }
    visits.push({ node: child as Node, outer: shadowed });
    return child;
  };
  const record = node as unknown as Record<string, unknown>;
  for (const key of visitorKeys[node.type] ?? []) {
    const value = record[key];
    record[key] = Array.isArray(value) ? value.map(child => next(child, key)) : next(value, key);
  }
  return visits;
}

/**
 * Writes the value of each `define` in place of its name, as the bundler does, so a test such as
 * `if (IS_NODE)` is decided as in the bundle. Only a free name is replaced.
 */
export function applyDefines(program: Node, define: Readonly<Record<string, string>>): void {
  const defines = definesOf(define);
  // A list and not a recursion, because the tree of a long `a + b + …` is as deep as it is long.
  const pending: Visit[] = defines.values.size > 0 ? [{ node: program, outer: new Set() }] : [];
  for (let visit = pending.pop(); visit !== undefined; visit = pending.pop()) {
    for (const next of replaceIn(visit, defines)) {
      pending.push(next);
    }
  }
}
