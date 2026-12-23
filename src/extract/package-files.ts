import type { Node } from 'oxc-parser';

import type { ApiRef } from '@/types.ts';

import { staticKey, strip } from './ast.ts';
import type { NodeOf } from './ast.ts';
import { resolveBinding } from './bindings.ts';
import type { VisitContext } from './context.ts';
import { declaringScope, isTracked, lookup } from './scope.ts';
import type { Scope } from './scope.ts';

/** The calls of `node:fs` that read a file, by module and path. */
const readers = new Set([
  'fs.readFileSync',
  'fs.readFile',
  'fs.createReadStream',
  'fs.promises.readFile',
  'fs/promises.readFile',
]);

/** The names that hold where the file of the code is: `__dirname` and `__filename`. */
const ownNames = new Set(['__dirname', '__filename']);

/** The members of `import.meta` that hold where the file is. */
const ownMeta = new Set(['url', 'dirname', 'filename']);

/** How many `const` names deep a path is followed, as in `const file = path.join(dir, 'x')`. */
const maxDepth = 3;

/** The function of a module that a call calls: `path.join(...)` or `join(...)`. */
function calledFunction(call: NodeOf<'CallExpression'>, scope: Scope): ApiRef | undefined {
  const callee = strip(call.callee);
  if (callee.type === 'Identifier') {
    const binding = lookup(scope, callee.name);
    return isTracked(binding) ? binding.ref : undefined;
  }
  const object = callee.type === 'MemberExpression' ? strip(callee.object) : undefined;
  const key =
    callee.type === 'MemberExpression' ? staticKey(callee.property, callee.computed) : undefined;
  const binding = object?.type === 'Identifier' ? lookup(scope, object.name) : undefined;
  return isTracked(binding) && binding.ref.path.length === 0 && key !== undefined
    ? { module: binding.ref.module, path: [key] }
    : undefined;
}

/** The value of a `const` that the nearest declaration of `name` gives it. */
function constantValue(name: string, scope: Scope): Node | undefined {
  const body = declaringScope(scope, name).body ?? [];
  for (const statement of body) {
    const declaration =
      statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
    if (declaration?.type !== 'VariableDeclaration' || declaration.kind !== 'const') continue;
    for (const { id, init } of declaration.declarations) {
      if (id.type === 'Identifier' && id.name === name && init !== null) return init;
    }
  }
  return undefined;
}

/** Whether a part of `path.resolve` may start at the root, so the result leaves the directory. */
const mayBeAbsolute = (node: Node): boolean => {
  const value = strip(node);
  return value.type !== 'Literal' || typeof value.value !== 'string' || value.value.startsWith('/');
};

/** A string in quotes that a URL resolves against its base: no root, no scheme and no host. */
function isRelative(node: Node): boolean {
  const value = strip(node);
  if (value.type !== 'Literal' || typeof value.value !== 'string') return false;
  // The URL parser drops leading spaces and control characters, and every tab and newline.
  let start = 0;
  while (start < value.value.length && (value.value.codePointAt(start) ?? 0) <= 0x20) start += 1;
  const text = value.value.slice(start).replaceAll(/[\t\n\r]/gu, '');
  return !/^(?:[a-z][\w+.-]*:|[/\\])/iu.test(text);
}

/** `path.join(dir, 'x')`, `path.resolve(dir, '../x')`, `fileURLToPath(url)` or `new URL('x', url)`. */
function isOwnCall(
  value: NodeOf<'CallExpression'> | NodeOf<'NewExpression'>,
  scope: Scope,
  depth: number,
): boolean {
  const [first, ...rest] = value.arguments;
  if (first === undefined || first.type === 'SpreadElement') return false;
  if (value.type === 'NewExpression') {
    const callee = strip(value.callee);
    const [, base] = value.arguments;
    const isUrl =
      callee.type === 'Identifier' && callee.name === 'URL' && lookup(scope, 'URL') === undefined;
    // `new URL('/x', base)` and `new URL('file:///x', base)` leave the directory of `base`.
    return (
      isUrl &&
      isRelative(first) &&
      base !== undefined &&
      base.type !== 'SpreadElement' &&
      isOwnPath(base, scope, depth)
    );
  }
  const ref = calledFunction(value, scope);
  if (ref?.module === 'url' && ref.path[0] === 'fileURLToPath')
    return isOwnPath(first, scope, depth);
  const name = ref?.module === 'path' ? ref.path[0] : undefined;
  // `path.join` keeps the directory whatever the other parts are; `path.resolve` does not.
  const kept = rest.every(
    part => part.type !== 'SpreadElement' && (name === 'join' || !mayBeAbsolute(part)),
  );
  return (name === 'join' || name === 'resolve') && kept && isOwnPath(first, scope, depth);
}

/**
 * Whether `node` is a path in the directory of the file of the code: `__dirname`, `__filename`,
 * `import.meta.url` and the like, directly or joined with relative parts, as in
 * `path.join(__dirname, 'x.css')`, `` `${__dirname}/x.css` `` or `new URL('x.css', import.meta.url)`.
 */
export function isOwnPath(node: Node, scope: Scope, depth = 0): boolean {
  const value = strip(node);
  if (value.type === 'Identifier') {
    if (ownNames.has(value.name)) return lookup(scope, value.name) === undefined;
    const init = depth < maxDepth ? constantValue(value.name, scope) : undefined;
    return init !== undefined && isOwnPath(init, scope, depth + 1);
  }
  if (value.type === 'MemberExpression') {
    const object = strip(value.object);
    return (
      object.type === 'MetaProperty' &&
      object.meta.name === 'import' &&
      ownMeta.has(staticKey(value.property, value.computed) ?? '')
    );
  }
  if (value.type === 'BinaryExpression') {
    return value.operator === '+' && isOwnPath(value.left, scope, depth);
  }
  if (value.type === 'TemplateLiteral') {
    const [start] = value.quasis;
    const [first] = value.expressions;
    return start?.value.cooked === '' && first !== undefined && isOwnPath(first, scope, depth);
  }
  return (
    (value.type === 'CallExpression' || value.type === 'NewExpression') &&
    isOwnCall(value, scope, depth)
  );
}

/**
 * Records a read of a file that the package ships, such as
 * `fs.readFileSync(path.join(__dirname, 'x.css'))`. A target whose deployed code holds only the
 * code of the bundle has no such file, see `classifyFile`.
 */
export function recordPackageFile(node: NodeOf<'CallExpression'>, context: VisitContext): void {
  const binding = resolveBinding(strip(node.callee), context);
  const [file] = node.arguments;
  if (
    !isTracked(binding) ||
    !readers.has([binding.ref.module, ...binding.ref.path].join('.')) ||
    file === undefined ||
    file.type === 'SpreadElement' ||
    !isOwnPath(file, context.scope)
  ) {
    return;
  }
  const usage = context.collector.api(binding.ref, node.callee.start);
  if (usage !== undefined) {
    usage.kind = 'file';
    usage.display = `${usage.display}(<package file>)`;
  }
}
