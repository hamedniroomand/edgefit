import { parseSync } from 'oxc-parser';
import { describe, expect, it } from 'vite-plus/test';

import { changedThroughAliases } from '@/extract/alias-changes.ts';
import { usagesOf } from '~/helpers.ts';

function changed(source: string): string[] {
  const { body } = parseSync('input.js', source).program;
  const declared = body.flatMap(statement =>
    statement.type === 'VariableDeclaration'
      ? statement.declarations.flatMap(declarator =>
          declarator.id.type === 'Identifier' ? [declarator.id.name] : [],
        )
      : [],
  );
  return [...changedThroughAliases(body, declared)].sort();
}

describe('changedThroughAliases', () => {
  it('goes up from a changed name to its source', () => {
    expect(changed('const a = {};\nconst o = a;\no.x = 1;')).toEqual(['a', 'o']);
  });

  it('goes down from a changed name, but not up again', () => {
    expect(changed('const a = {};\nconst b = {};\nconst o = a || b;\na.x = 1;')).toEqual([
      'a',
      'o',
    ]);
  });

  it('goes up to each source of a changed name that may hold either', () => {
    expect(changed('const a = {};\nconst b = {};\nconst o = a || b;\no.x = 1;')).toEqual([
      'a',
      'b',
      'o',
    ]);
  });

  it('keeps two names that two functions declare apart', () => {
    const source =
      'const m = {};\nfunction f() {\n  const m = {};\n  m.x = 1;\n}\nfunction g() {\n  const n = m;\n}';
    expect(changed(source)).toEqual([]);
  });

  it('does not count a new value of a name as a change of its object', () => {
    expect(changed('const a = {};\nlet o = a;\no = {};')).toEqual([]);
  });
});

describe('a computed key from an object that another name changes', () => {
  const fs = "import fs from 'node:fs';\n";

  it('keeps the key of an object that only another side of || changes', () => {
    const source = `${fs}const b = { k: 'readFileSync' };\nconst a = {};\nconst o = a || b;\na.x = 1;\nfs[b.k]('x');`;
    expect(usagesOf(source)).toContain('api node:fs.readFileSync');
  });
});
