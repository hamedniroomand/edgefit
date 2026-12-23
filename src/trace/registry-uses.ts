import type { Node } from 'oxc-parser';

import { childNodes, isFunction, isTypeOnly, staticKey, strip } from '@/extract/ast.ts';

import { requireCall } from './cjs-forms.ts';
import { memberMention } from './mentions.ts';

/** `require('s').name.member.key`: a read of one key in a member of an object that a module exports. */
interface RequiredRead {
  call: Node;
  name: string;
  member: string;
  key: string;
}

/** How a module uses the objects that it can share with other modules. */
export interface RegistryUses {
  /** How often the module sets each `name.member`. */
  writes: Map<string, number>;
  /** The names of the objects that get a value that reads `this`, which can then be the object. */
  thisIn: Set<string>;
  /**
   * The objects, as `name` or `name.member`, that get a value which can be a function from
   * elsewhere. When such a function reads `this`, that is the object.
   */
  givenOther: Set<string>;
  /** The keys that the module reads straight from a `require`, by specifier. */
  required: Map<string, RequiredRead[]>;
  /** The specifiers that some `require` loads in a way that is not read. */
  unread: Set<string>;
}

export const noRegistryUses = (): RegistryUses => ({
  writes: new Map(),
  thisIn: new Set(),
  givenOther: new Set(),
  required: new Map(),
  unread: new Set(),
});

/** The name at the start of `name.a.b`, or of `name[a].b`. */
function rootName(node: Node): string | undefined {
  let inner = strip(node);
  while (inner.type === 'MemberExpression') {
    inner = strip(inner.object);
  }
  return inner.type === 'Identifier' ? inner.name : undefined;
}

/** The name of the object that the node gives a value to. */
function filledName(node: Node): string | undefined {
  if (node.type === 'AssignmentExpression') {
    return rootName(node.left);
  }
  return node.type === 'VariableDeclarator' && node.id.type === 'Identifier'
    ? node.id.name
    : undefined;
}

const plainValues = new Set(['Literal', 'TemplateLiteral', 'NewExpression', 'ClassExpression']);

/** Whether the value is no function from elsewhere: `filledName` sees the `this` of a function in place. */
function isOwnValue(value: Node, name = ''): boolean {
  const inner = strip(value);
  if (inner.type === 'AssignmentExpression') {
    return isOwnValue(inner.right, name);
  }
  const read = inner.type === 'CallExpression' ? strip(inner.callee) : inner;
  return (
    isFunction(inner) ||
    plainValues.has(inner.type) ||
    inner.type === 'ObjectExpression' ||
    inner.type === 'ArrayExpression' ||
    // What the object holds, or what a function of the object gives.
    (read.type === 'MemberExpression' && rootName(read) === name)
  );
}

/** The text `name` or `name.member` of the object that a write goes into. */
function filledObject(left: Node): string | undefined {
  const inner = strip(left);
  if (inner.type !== 'MemberExpression') {
    return undefined;
  }
  const object = strip(inner.object);
  if (object.type === 'Identifier') {
    return object.name;
  }
  const isDeep = object.type === 'MemberExpression' && strip(object.object).type !== 'Identifier';
  // `name[key].a = value` can go into any member.
  return isDeep ? undefined : (memberMention(object) ?? rootName(object));
}

/** Notes the values from elsewhere in `const name = { a, member: { b } }`. */
function noteDeclared(uses: RegistryUses, object: Node, text: string, deep: boolean): void {
  for (const property of object.type === 'ObjectExpression' ? object.properties : []) {
    const key =
      property.type === 'Property' ? staticKey(property.key, property.computed) : undefined;
    const value = property.type === 'Property' ? strip(property.value) : undefined;
    if (value === undefined || !isOwnValue(value)) {
      uses.givenOther.add(text);
    } else if (!deep && key !== undefined) {
      noteDeclared(uses, value, `${text}.${key}`, true);
    }
  }
}

/** Notes the writes to `name.member`, and the objects whose values read `this`. */
export function noteWrites(uses: RegistryUses, body: readonly Node[]): void {
  const visit = (node: Node, filled: readonly string[]): void => {
    if (isTypeOnly(node)) {
      return;
    }
    if (node.type === 'ThisExpression') {
      for (const name of filled) {
        uses.thisIn.add(name);
      }
    }
    if (node.type === 'AssignmentExpression') {
      const member = memberMention(strip(node.left));
      if (member !== undefined) {
        uses.writes.set(member, (uses.writes.get(member) ?? 0) + 1);
      }
      const object = filledObject(node.left);
      if (object !== undefined && !isOwnValue(node.right, rootName(node.left))) {
        uses.givenOther.add(object);
      }
    }
    if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && node.init !== null) {
      noteDeclared(uses, strip(node.init), node.id.name, false);
    }
    const name = filledName(node);
    const inside = name === undefined || filled.includes(name) ? filled : [...filled, name];
    for (const child of childNodes(node)) {
      visit(child, inside);
    }
  };
  for (const node of body) {
    visit(node, []);
  }
}

function requiredRead(node: Node): (RequiredRead & { specifier: string }) | undefined {
  const keys: string[] = [];
  let inner = strip(node);
  while (inner.type === 'MemberExpression' && keys.length < 3) {
    const key = staticKey(inner.property, inner.computed);
    if (key === undefined) {
      return undefined;
    }
    keys.unshift(key);
    inner = strip(inner.object);
  }
  const [name, member, key] = keys;
  const found = requireCall(inner);
  return name === undefined || member === undefined || key === undefined || found?.call !== inner
    ? undefined
    : { call: inner, specifier: found.specifier, name, member, key };
}

/** Notes what the `require` calls in `calls` read, which no name of the module holds. */
export function noteRequired(
  uses: RegistryUses,
  body: readonly Node[],
  calls: ReadonlyMap<Node, string>,
): void {
  const read = new Set<Node>();
  const visit = (node: Node): void => {
    const found = requiredRead(node);
    if (found !== undefined && calls.has(found.call)) {
      read.add(found.call);
      uses.required.set(found.specifier, [...(uses.required.get(found.specifier) ?? []), found]);
    }
    for (const child of childNodes(node)) {
      visit(child);
    }
  };
  if (calls.size > 0) {
    for (const node of body) {
      visit(node);
    }
  }
  for (const [call, specifier] of calls) {
    if (!read.has(call)) {
      uses.unread.add(specifier);
    }
  }
}
