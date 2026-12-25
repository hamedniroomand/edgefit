import { readFileSync } from 'node:fs';

import { parseJSONC } from 'confbox';

import { EdgefitError } from '@/errors.ts';

/** The text of a config file. One that cannot be read is a problem of the project, not a bug. */
export function readConfigText(file: string): string {
  try {
    return readFileSync(file, 'utf8');
  } catch (error) {
    throw new EdgefitError(`Could not read ${file}: ${(error as Error).message}`);
  }
}

/** Parses a JSON-with-comments config file's text, naming the file on errors. */
export function parseJsonc(text: string, file: string): unknown {
  try {
    return parseJSONC(text, { allowTrailingComma: true });
  } catch (error) {
    throw new EdgefitError(`Could not parse ${file}: ${(error as Error).message}`);
  }
}
