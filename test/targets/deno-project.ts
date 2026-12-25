import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/** A temporary project with these files, keyed by path. */
export function project(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), 'edgefit-deno-imports-'));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  return root;
}

const manifest = JSON.stringify({ name: 'zed', type: 'module', exports: { '.': './i.js' } });

export const zed: Record<string, string> = {
  'node_modules/zed/package.json': manifest,
  'node_modules/zed/i.js': 'export const zed = 1;\n',
};

export function worker(...imports: string[]): string {
  return [...imports, 'export default { fetch: () => new Response("x") };', ''].join('\n');
}
