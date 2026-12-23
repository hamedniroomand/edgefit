import type { Node } from 'oxc-parser';

import { pushChildNodes, staticKey, strip } from '@/extract/ast.ts';

/** Whether a read or a write of a member such as `name.a.b` can run a getter or a setter. */
export type RunsAccessor = (member: Node) => boolean;

/** The key of a getter or a setter, `undefined` when it is not known, or `false` for another node. */
function accessorKey(node: Node): string | false | undefined {
  if (node.type === 'Identifier') {
    return node.name === '__defineGetter__' || node.name === '__defineSetter__' ? undefined : false;
  }
  if (node.type !== 'MethodDefinition' && node.type !== 'Property') {
    return false;
  }
  const key = staticKey(node.key, node.computed);
  if (node.kind === 'get' || node.kind === 'set') {
    return key;
  }
  // `{ get: … }` can be a descriptor, and the name that it is for is elsewhere.
  return node.type === 'Property' && (key === 'get' || key === 'set') ? undefined : false;
}

/**
 * Reads the names of the getters and the setters that the module declares. The name decides, not
 * the object: a class can inherit an accessor, and another name can stand for the class. An
 * accessor of another module is not seen.
 */
export function accessorsOf(body: readonly Node[]): RunsAccessor {
  const names = new Set<string>();
  const pending: Node[] = [...body];
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    const key = accessorKey(node);
    if (key === undefined) {
      return () => true;
    }
    if (key !== false) {
      names.add(key);
    }
    pushChildNodes(pending, node);
  }
  return member => {
    let current = strip(member);
    while (current.type === 'MemberExpression') {
      const key = staticKey(current.property, current.computed);
      if (key === undefined || names.has(key)) {
        return true;
      }
      current = strip(current.object);
    }
    return false;
  };
}
