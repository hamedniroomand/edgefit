import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { parseSync } from 'oxc-parser';
import type { Node } from 'oxc-parser';

import { childNodes, staticKey } from '@/extract/ast.ts';

const nextConfigs = ['js', 'mjs', 'cjs', 'ts', 'mts'].map(extension => `next.config.${extension}`);

/** The Next.js config files of the project. */
export function findNextConfigs(root: string): string[] {
  return nextConfigs.map(name => path.join(root, name)).filter(file => existsSync(file));
}

function setsKey(node: Node, key: string): boolean {
  if (node.type === 'Property' && staticKey(node.key, node.computed) === key) {
    return true;
  }
  if (node.type === 'AssignmentExpression' && node.left.type === 'MemberExpression') {
    const { property, computed } = node.left;
    if (staticKey(property, computed) === key) {
      return true;
    }
  }
  return childNodes(node).some(child => setsKey(child, key));
}

/**
 * With `experimental.urlImports`, Next.js bundles a module from a URL, so the import can work. The
 * config can be built in many ways, so a property of that name counts wherever the file sets it.
 */
export function bundlesUrls(root: string): boolean {
  return findNextConfigs(root).some(file => {
    const { program } = parseSync(file, readFileSync(file, 'utf8'), {
      lang: file.endsWith('ts') ? 'ts' : 'js',
    });
    return setsKey(program, 'urlImports');
  });
}
