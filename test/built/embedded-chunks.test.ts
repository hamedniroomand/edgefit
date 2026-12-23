import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vite-plus/test';

import { findEmbeddedChunks } from '@/built/embedded-chunks.ts';
import { OutputSourceMap } from '@/built/source-map.ts';

const push = '(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["chunks/a.js",e=>{';
const chunkCode = [`${push}setImmediate()`, 'run()}]);', ''];

// Next.js 16.5 writes the map of a chunk as an index map: one section per module.
const chunkMap = {
  version: 3,
  sources: [],
  sections: [
    {
      offset: { line: 0, column: 0 },
      map: { version: 3, sources: ['../../../../src/lib.js'], names: [], mappings: 'AAAA;AACA' },
    },
  ],
};

// `vercel build` pastes the chunk after `/**/;`, keeps its comment, and maps only its own lines.
const functionCode = [
  'globalThis._ENTRIES = {};',
  `/**/;${chunkCode[0]}`,
  ...chunkCode.slice(1),
  '//# sourceMappingURL=a.js.map',
  'export default 1;',
].join('\n');
const functionMap = { version: 3, sources: ['entries.js'], names: [], mappings: 'AAAA' };

function project(chunk: string = chunkCode.join('\n')): { root: string; file: string } {
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-chunks-'));
  const chunks = path.join(root, '.next/server/edge/chunks');
  mkdirSync(chunks, { recursive: true });
  writeFileSync(path.join(chunks, 'a.js'), `${chunk}\n//# sourceMappingURL=a.js.map`);
  writeFileSync(path.join(chunks, 'a.js.map'), JSON.stringify(chunkMap));
  const output = path.join(root, '.vercel/output/functions/x.func');
  mkdirSync(output, { recursive: true });
  const file = path.join(output, 'index.js');
  writeFileSync(file, functionCode);
  writeFileSync(`${file}.map`, JSON.stringify(functionMap));
  return { root, file };
}

describe('findEmbeddedChunks', () => {
  it('finds a chunk that the function file holds whole, by its first line and its comment', () => {
    const { root } = project();
    expect(findEmbeddedChunks(functionCode, root)).toEqual([
      { start: 2, end: 5, offset: 5, file: path.join(root, '.next/server/edge/chunks/a.js') },
    ]);
  });

  it('leaves out a chunk whose file has other code, or that has no file', () => {
    expect(findEmbeddedChunks(functionCode, project('other();').root)).toEqual([]);
    const empty = mkdtempSync(path.join(tmpdir(), 'edgefit-chunks-'));
    expect(findEmbeddedChunks(functionCode, empty)).toEqual([]);
  });
});

describe('OutputSourceMap of a function that holds chunks', () => {
  it("maps a line that the function's map leaves out through the map of its chunk", () => {
    const { root, file } = project();
    const map = OutputSourceMap.read(file, root);
    const lib = path.join(root, 'src/lib.js');
    // The first line of the chunk starts after `/**/;`.
    expect(map?.original({ file, line: 2, column: 6 })).toEqual({ file: lib, line: 1, column: 1 });
    expect(map?.original({ file, line: 3, column: 1 })).toEqual({ file: lib, line: 2, column: 1 });
    expect(map?.original({ file, line: 6, column: 1 })).toBeUndefined();
    expect(map?.sources).toEqual([path.join(path.dirname(file), 'entries.js'), lib]);
  });

  it('keeps the map of the function for its own lines, and without the project root', () => {
    const { root, file } = project();
    expect(OutputSourceMap.read(file, root)?.original({ file, line: 1, column: 1 })?.file).toBe(
      path.join(path.dirname(file), 'entries.js'),
    );
    expect(OutputSourceMap.read(file)?.original({ file, line: 2, column: 6 })).toBeUndefined();
  });
});
