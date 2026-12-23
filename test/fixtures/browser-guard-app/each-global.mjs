import fs from 'node:fs';

export function save() {
  if (typeof window !== 'undefined') fs.openSync('window');
  if (typeof document !== 'undefined') fs.readSync(1);
  if (typeof HTMLAnchorElement !== 'undefined') fs.writeSync(1, '');
  if (typeof Deno !== 'undefined') fs.statSync('deno');
  if (typeof Bun !== 'undefined') fs.rmSync('bun');
  if (typeof window === 'undefined') fs.closeSync(1);
}
