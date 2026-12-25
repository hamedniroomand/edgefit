import { describe, expect, it } from 'vite-plus/test';

import { extractUsages } from '@/extract/index.ts';
import { usagesOf } from '~/helpers.ts';

/** `first`, then `count` plain names, then `last`, all joined with `operator`. */
function chain(operator: string, count: number, first: string, last: string): string {
  const middle = Array.from({ length: count }, (_, index) => `x${index}`);
  return [first, ...middle, last].join(` ${operator} `);
}

/** The source of a case, with `count` names between the two operands that are read. */
function source(shape: string, count: number): string {
  const read = (operator: string): string => chain(operator, count, 'process.a', 'process.b');
  const checked = (operator: string, first: string): string =>
    chain(operator, count, first, 'process.a.b()');
  const sources: Record<string, string> = {
    '+': `const v = ${read('+')};`,
    '&&': `const v = ${read('&&')};`,
    '||': `const v = ${read('||')};`,
    '??': `const v = ${read('??')};`,
    ',': `const v = (${read(',')});`,
    'a test of &&': `if (${read('&&')}) process.c();`,
    'a test of ||': `if (${read('||')}) process.c();`,
    'mixed arithmetic': `const v = ${read('- x +')};`,
    // The first operand is the check that covers the last one.
    'a check in &&': `${checked('&&', 'process.a')};`,
    'a check in ||': `${checked('||', '!process.a')};`,
  };
  return sources[shape] ?? '';
}

const operators = ['+', '&&', '||', '??', ',', 'mixed arithmetic'];
const checks = ['a test of &&', 'a check in &&', 'a check in ||'];
const shapes = [...operators, ...checks];

describe('a long chain of an operator', () => {
  it.each(shapes)('reads %s as a short chain', shape => {
    const short = usagesOf(source(shape, 1));
    expect(short.length).toBeGreaterThan(0);
    expect(usagesOf(source(shape, 5000))).toEqual(short);
    expect(usagesOf(source(shape, 20_000))).toEqual(short);
  });

  it('reads each operand of a test of ||', () => {
    const [usage, ...rest] = usagesOf(source('a test of ||', 20_000));
    expect(rest).toEqual([]);
    expect(usage).toMatch(/^api node:process\.c \[unless no node:process\.a, no global x0, /u);
    expect(usage).toMatch(/, no global x19999, no node:process\.b\]$/u);
  });

  it('keeps the order of the operands', () => {
    const names = Array.from({ length: 500 }, (_, index) => `process.p${index}`);
    expect(usagesOf(`const v = ${names.join(' + ')};`)).toEqual(
      names.map(name => `api node:${name}`),
    );
  });

  it('follows a `require` argument through a long row of names', () => {
    const names = Array.from({ length: 5000 }, (_, at) => `const a${at + 1} = a${at};`);
    const source = `export function load(a0) { ${names.join(' ')} return require(a5000); }`;
    const options = { globals: new Set<string>(), nodeEnv: 'production' };
    expect(extractUsages('a.js', source, options)).toMatchObject([{ supplied: true }]);
  });

  it('says that it cannot read a file that is still too deep', () => {
    const calls = '.b()'.repeat(20_000);
    expect(usagesOf(`process.a()${calls};`)).toEqual(['dynamic <unparsed file>']);
  });
});
