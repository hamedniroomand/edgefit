import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

import { build } from 'esbuild';
import type { Plugin } from 'esbuild';

async function bundleConfig(file: string, plugins: Plugin[]): Promise<string> {
  const result = await build({
    plugins,
    entryPoints: [file],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
    // Dependencies such as `edgefit` itself resolve from the project's node_modules at import time.
    packages: 'external',
    logLevel: 'silent',
  });
  return result.outputFiles[0]?.text ?? '';
}

let temporaryCount = 0;

/**
 * Bundles a config of the project to a temporary module next to it, so TypeScript configs load on
 * any supported Node version and relative imports keep resolving, then imports it.
 */
export async function importConfig(file: string, plugins: Plugin[] = []): Promise<unknown> {
  // A count, as two loads in the same millisecond would else import the same module.
  temporaryCount += 1;
  const temporary = path.join(
    path.dirname(file),
    `.${path.parse(file).name}.${process.pid}.${Date.now()}.${temporaryCount}.mjs`,
  );
  const code = await bundleConfig(file, plugins);
  try {
    await writeFile(temporary, code);
    const module = (await import(pathToFileURL(temporary).href)) as { default?: unknown };
    return module.default;
  } finally {
    await rm(temporary, { force: true });
  }
}
