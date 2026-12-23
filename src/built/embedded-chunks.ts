import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * A Turbopack chunk that `vercel build` pasted whole into the file of an Edge function. The chunk
 * keeps its own `//# sourceMappingURL` comment. Since Next.js 16.5 the map of a chunk is an index
 * map (`sections`), and the map that Vercel writes for the function leaves such chunks out, so
 * their lines map only through the chunk's own map.
 */
export interface EmbeddedChunk {
  /** The 1-based line of the function file where the chunk starts. */
  start: number;
  /** The 1-based line of the chunk's `sourceMappingURL` comment. */
  end: number;
  /** How many columns the function file adds before the chunk on its first line. */
  offset: number;
  /** The chunk file that Next.js wrote, with its map beside it. */
  file: string;
}

// Vercel puts each chunk on a line of its own, after `/**/;`.
const prefix = '/**/;';
const chunkName =
  /^\(globalThis\.TURBOPACK\s*\|\|\s*\(globalThis\.TURBOPACK\s*=\s*\[\]\)\)\.push\(\["([^"]+)"/u;
const mappingComment = /^\/\/[#@]\s*sourceMappingURL=\S+$/u;

/** The folders where Next.js writes the chunks of the Edge runtime, from the project root. */
const chunkFolders = ['.next/server/edge', '.next/server'];

/** The lines of a chunk file before its `sourceMappingURL` comment, if it ends with one. */
function codeLines(text: string): string[] | undefined {
  const lines = text.replace(/\n$/u, '').split('\n');
  const last = lines.pop();
  return last !== undefined && mappingComment.test(last) ? lines : undefined;
}

/** The chunk file that `name` names, when its code is the same as `lines` of the function file. */
function chunkFile(name: string, lines: readonly string[], root: string): string | undefined {
  for (const folder of chunkFolders) {
    const file = path.join(root, folder, name);
    if (!existsSync(file)) continue;
    const code = codeLines(readFileSync(file, 'utf8'));
    if (code?.length === lines.length && code.every((line, index) => line === lines[index])) {
      return file;
    }
  }
  return undefined;
}

/**
 * The chunks that the function file `text` holds whole, each matched to the chunk file that Next.js
 * wrote under `root`. A chunk whose code differs from that file is left out, so its lines keep the
 * map of the function file.
 */
export function findEmbeddedChunks(text: string, root: string): EmbeddedChunk[] {
  const lines = text.split('\n');
  const chunks: EmbeddedChunk[] = [];
  let start: number | undefined;
  for (const [index, line] of lines.entries()) {
    if (line.startsWith(prefix)) {
      start = chunkName.test(line.slice(prefix.length)) ? index : undefined;
    } else if (start !== undefined && mappingComment.test(line.replace(/;$/u, ''))) {
      const name = chunkName.exec(lines[start]?.slice(prefix.length) ?? '')?.[1] ?? '';
      const code = lines
        .slice(start, index)
        .map((text, at) => (at === 0 ? text.slice(prefix.length) : text));
      const file = chunkFile(name, code, root);
      if (file !== undefined) {
        chunks.push({ start: start + 1, end: index + 1, offset: prefix.length, file });
      }
      start = undefined;
    }
  }
  return chunks;
}
