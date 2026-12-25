import type { ArrowFunctionExpression, Function as FunctionNode, Node } from 'oxc-parser';

import { append, childNodes, pushChildNodes, staticKey, strip } from './ast.ts';
import { patternNames } from './declarations.ts';

export type LocalFunction = FunctionNode | ArrowFunctionExpression;

function isFunction(node: Node): node is LocalFunction {
  return (
    node.type === 'FunctionDeclaration' ||
    node.type === 'FunctionExpression' ||
    node.type === 'ArrowFunctionExpression'
  );
}

/** A plain name, or a member of `this` as `this.name`: what a value can be set to. */
function targetName(node: Node): string | undefined {
  if (node.type === 'Identifier') {
    return node.name;
  }
  if (node.type !== 'MemberExpression' || node.object.type !== 'ThisExpression') {
    return undefined;
  }
  const key = staticKey(node.property, node.computed);
  return key === undefined ? undefined : `this.${key}`;
}

/** The values that each name and `this` member is set to in a function: by its declarations and its assignments. */
function valuesSetIn(root: LocalFunction): Map<string, Node[]> {
  const values = new Map<string, Node[]>();
  const pending: Node[] = root.body === null ? [] : [root.body];
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    if (node.type === 'VariableDeclarator' && node.init !== null) {
      const name = targetName(node.id);
      if (name !== undefined) append(values, name, node.init);
    } else if (node.type === 'AssignmentExpression') {
      const name = targetName(node.left);
      if (name !== undefined) append(values, name, node.right);
    }
    pushChildNodes(pending, node);
  }
  return values;
}

/** Whether an expression joins a string it spells out with other values: a path prefix, not a module name. */
function joinsLiteral(node: Node): boolean {
  if (node.type === 'TemplateLiteral') {
    return node.quasis.some(quasi => (quasi.value.cooked ?? '') !== '');
  }
  return (
    node.type === 'BinaryExpression' &&
    node.operator === '+' &&
    [node.left, node.right].some(side => strip(side).type === 'Literal')
  );
}

type Chain = {
  functions: readonly LocalFunction[];
  /** `valuesSetIn` of the outermost function, which is read once for the whole file. */
  set: ReadonlyMap<string, readonly Node[]>;
};

/** The expressions that the value of `node` comes from. */
function sourcesOf(node: Node, set: Chain['set']): readonly Node[] {
  if (node.type === 'Identifier') {
    return set.get(node.name) ?? [];
  }
  if (node.type === 'MemberExpression') {
    const name = targetName(node);
    return [node.object, ...(name === undefined ? [] : (set.get(name) ?? []))];
  }
  if (node.type === 'CallExpression') {
    const callee = strip(node.callee);
    const parts = callee.type === 'MemberExpression' ? [callee.object] : [];
    return [...parts, ...node.arguments];
  }
  if (node.type === 'LogicalExpression') {
    return [node.left, node.right];
  }
  return node.type === 'ConditionalExpression' ? [node.consequent, node.alternate] : [];
}

/**
 * Whether the value of an expression comes from what the caller gives a function: a parameter, a
 * member or a call result of one, or a name that is set from such a value in the function. A name
 * can be set from a long row of other names, so the walk keeps its own stack.
 */
function isSupplied(node: Node, { functions, set }: Chain): boolean {
  const seen = new Set<Node>();
  const pending = [node];
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    const inner = strip(next);
    if (seen.has(inner) || joinsLiteral(inner)) continue;
    seen.add(inner);
    const isParameter =
      inner.type === 'Identifier' &&
      functions.some(fn => fn.params.some(param => patternNames(param).includes(inner.name)));
    if (isParameter) return true;
    for (const source of sourcesOf(inner, set)) pending.push(source);
  }
  return false;
}

/** The names that the file calls, or builds with `new`, by a plain name. */
function calledNames(body: readonly Node[]): Set<string> {
  const names = new Set<string>();
  const pending = [...body];
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    const callee =
      node.type === 'CallExpression' || node.type === 'NewExpression'
        ? strip(node.callee)
        : undefined;
    if (callee?.type === 'Identifier') {
      names.add(callee.name);
    }
    pushChildNodes(pending, node);
  }
  return names;
}

/**
 * The `require(x)` and `import(x)` of a file whose `x` is a parameter of the enclosing function, a
 * property of one, or a value set from one, such as `require(mod)` after `mod = options.engine`.
 * The module is the one that the user of the function names. That holds only when the file does
 * not call the outermost function by its name: then the file names the module itself.
 * `functions` maps the plain names of the file to their functions.
 */
export function findSuppliedLoads(
  body: readonly Node[],
  functions: ReadonlyMap<string, LocalFunction>,
): Set<Node> {
  const found = new Set<Node>();
  const called = calledNames(body);
  const isCalledHere = (fn: LocalFunction): boolean =>
    [...functions].some(([name, other]) => other === fn && called.has(name));
  const indexes = new Map<LocalFunction, Chain['set']>();
  const setIn = (fn: LocalFunction): Chain['set'] => {
    const known = indexes.get(fn) ?? valuesSetIn(fn);
    indexes.set(fn, known);
    return known;
  };
  const visit = (node: Node, functions: readonly LocalFunction[]): void => {
    const scope = isFunction(node) ? [...functions, node] : functions;
    const load =
      node.type === 'CallExpression' &&
      strip(node.callee).type === 'Identifier' &&
      (strip(node.callee) as { name: string }).name === 'require'
        ? node.arguments[0]
        : node.type === 'ImportExpression'
          ? node.source
          : undefined;
    const [outermost] = scope;
    if (
      load !== undefined &&
      outermost !== undefined &&
      !isCalledHere(outermost) &&
      isSupplied(load, { functions: scope, set: setIn(outermost) })
    ) {
      found.add(node);
    }
    for (const child of childNodes(node)) {
      visit(child, scope);
    }
  };
  for (const node of body) {
    visit(node, []);
  }
  return found;
}
