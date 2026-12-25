// Usage: node run-gaps.mjs [results.json]
// Prints the rows of the package table that fail on workerd and have no suggested fix. The default
// file is the one `vp run docs:results` downloads. Build the CLI first. The script installs the
// failing packages in a temporary folder, without their install scripts, and runs `edgefit check`
// on an import of each whole package, with the suggestions of this checkout. A row has a fix when at
// least one of its errors has one, so read the counts of the rows it lists as partly covered too.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { failingRows, formatGaps, rowResult } from './gaps.mjs';
import { readList } from './list.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

function checkRow(directory, row, specifier) {
  const entry = `${row.file}.js`;
  writeFileSync(
    path.join(directory, entry),
    `import * as all from '${specifier}';\nexport default { fetch: () => new Response(String(all)) };\n`,
  );
  const cli = path.join(root, 'dist/cli/main.mjs');
  const args = [cli, 'check', '--entry', entry, '--target', 'workerd', '--format', 'json'];
  const run = spawnSync(process.execPath, args, { cwd: directory, encoding: 'utf8' });
  return rowResult(row.name, run);
}

function main(file) {
  const rows = failingRows(JSON.parse(readFileSync(file, 'utf8')));
  const mains = new Map(readList().map(entry => [entry.name, entry.main]));
  const directory = mkdtempSync(path.join(tmpdir(), 'edgefit-gaps-'));
  try {
    writeFileSync(path.join(directory, 'package.json'), '{ "private": true, "type": "module" }\n');
    const specs = rows.map(row => `${row.name}@${row.resolved}`);
    const flags = ['--ignore-scripts', '--no-audit', '--no-fund', '--legacy-peer-deps'];
    execFileSync('npm', ['install', ...flags, ...specs], { cwd: directory, stdio: 'ignore' });
    const checked = rows.map(row => {
      const subpath = mains.get(row.name)?.slice(1) ?? '';
      return checkRow(directory, row, `${row.name}${subpath}`);
    });
    console.log(formatGaps(checked));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

main(process.argv[2] ?? path.join(root, 'docs/public/packages/results.json'));
