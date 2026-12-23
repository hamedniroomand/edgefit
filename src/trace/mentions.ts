import type { Node } from 'oxc-parser';

import { childNodes, isFunction, isTypeOnly, staticKey, strip } from '@/extract/ast.ts';
import { ownNames, parameterNames } from '@/extract/set-again.ts';

import { isExportsMember, isModuleExports, isName, opaqueNames } from './cjs-forms.ts';

/** The call of `require` whose result a declared name holds. */
function declaredRequire(node: Node): Node | undefined {
  const call =
    node.type === 'VariableDeclarator' && node.init !== null ? strip(node.init) : undefined;
  return call?.type === 'CallExpression' && isName(call.callee, 'require') ? call : undefined;
}

/** What an assignment, an update or a `delete` writes to. */
function writeTarget(node: Node): Node | undefined {
  if (node.type === 'AssignmentExpression') {
    return node.left;
  }
  if (node.type === 'UpdateExpression') {
    return node.argument;
  }
  return node.type === 'UnaryExpression' && node.operator === 'delete' ? node.argument : undefined;
}

/** Whether code writes into the exports of the module. With `local`, a write through `exports`, as `exports.a = 1`, goes to a local variable. */
function writesExports(node: Node, local: boolean): boolean {
  const written = writeTarget(node);
  if (written === undefined || !isExportsMember(written)) {
    return false;
  }
  const inner = strip(written);
  return !(local && inner.type === 'MemberExpression' && isName(strip(inner.object), 'exports'));
}

/** A TypeScript parameter decorator, such as `@Inject(token) exports`, runs in the scope around the class. */
function hasDecorators(node: Node): boolean {
  return 'decorators' in node && Array.isArray(node.decorators) && node.decorators.length > 0;
}

/**
 * Whether `node` declares its own `exports` for `child`. A parameter or a default value does not
 * see the names that the function body declares. The name of a function declaration and the value
 * that a `switch` tests belong to the scope around them.
 */
function declaresExports(node: Node, child: Node, own: readonly string[]): boolean {
  if (
    (node.type === 'FunctionDeclaration' && child === node.id) ||
    (node.type === 'SwitchStatement' && child === node.discriminant) ||
    (isFunction(node) && child !== node.body && hasDecorators(child))
  ) {
    return false;
  }
  return (isFunction(node) && child !== node.body ? parameterNames(node) : own).includes('exports');
}

/** The text `module.exports.a` or `a.b` for a member read with a plain name. Such a read gives no other mention. */
export function memberMention(node: Node): string | undefined {
  if (node.type !== 'MemberExpression' || node.computed || node.property.type !== 'Identifier') {
    return undefined;
  }
  if (isModuleExports(node.object)) {
    return `module.exports.${node.property.name}`;
  }
  return node.object.type === 'Identifier'
    ? `${node.object.name}.${node.property.name}`
    : undefined;
}

/** A read of a key in a member of a name, as `key` in `name.member.key` or `name.member['key']`. */
export interface DeepRead {
  /** The text `name.member`. */
  member: string;
  key: string;
}

/** The mention for a `DeepRead`, which no name of a module can be. */
export const deepMention = ({ member, key }: DeepRead): string => `.${member}.${key}`;

/** The read that `deepMention` gives. The key can hold a dot, and the name and the member cannot. */
export function deepRead(mention: string): DeepRead | undefined {
  const [, member, key] = /^\.([^.]+\.[^.]+)\.(.*)$/su.exec(mention) ?? [];
  return member === undefined || key === undefined ? undefined : { member, key };
}

/** Reads `name.member.key`. The keys after it are not read. */
export function deepReadOf(node: Node): DeepRead | undefined {
  const inner = strip(node);
  if (inner.type !== 'MemberExpression') {
    return undefined;
  }
  const object = strip(inner.object);
  const key = staticKey(inner.property, inner.computed);
  const root = object.type === 'MemberExpression' ? strip(object.object) : undefined;
  if (key === undefined || root === undefined || opaqueNames.has(key)) {
    return undefined;
  }
  const member =
    root.type === 'Identifier' && !opaqueNames.has(root.name) ? memberMention(object) : undefined;
  return member === undefined ? undefined : { member, key };
}

function deepMentionOf(node: Node): string | undefined {
  const deep = deepReadOf(node);
  return deep === undefined ? undefined : deepMention(deep);
}

/** The parts of a node that can name something. The `name` of `a.b.name` is a property, not the `name` of the module. */
function namingNodes(node: Node): Node[] {
  return node.type === 'MemberExpression' &&
    !node.computed &&
    node.property.type === 'Identifier' &&
    !opaqueNames.has(node.property.name)
    ? [node.object]
    : childNodes(node);
}

/**
 * `local` is set inside a function, block, loop, `switch` or `catch` that declares its own `exports`. There, a
 * mention of `exports` is a local variable, not the exports of the module. A local `module` or
 * `eval` stays a mention: a bundle runtime declares its own `module`, and a call of a local `eval`
 * can still be a direct eval, which sees the module scope.
 */
export function mentionsIn(node: Node, names = new Set<string>(), local = false): Set<string> {
  if (isTypeOnly(node)) {
    return names;
  }
  const required = declaredRequire(node);
  if (required !== undefined) {
    // The name that a `require` declares is a use only where the code reads it.
    return mentionsIn(required, names, local);
  }
  if (writesExports(node, local)) {
    // Code that writes the exports changes them after the module loads: they cannot be read.
    names.add('exports');
  }
  const member = memberMention(node) ?? deepMentionOf(node);
  if (member !== undefined) {
    if (!(local && member.startsWith('exports.'))) {
      names.add(member);
    }
    return names;
  }
  if (
    (node.type === 'Identifier' || (node.type === 'JSXIdentifier' && node.name !== 'this')) &&
    !(local && node.name === 'exports')
  ) {
    names.add(node.name);
  }
  const own = local ? [] : ownNames(node);
  for (const child of namingNodes(node)) {
    mentionsIn(child, names, local || (own.length > 0 && declaresExports(node, child, own)));
  }
  return names;
}
