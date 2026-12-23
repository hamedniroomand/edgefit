import type { Node } from 'oxc-parser';

import { isFunction, pushChildNodes } from '@/extract/ast.ts';
import type { NodeOf } from '@/extract/ast.ts';

import { rootNames } from './builder.ts';
import type { ShapeBuilder, Unit } from './builder.ts';
import { addRegistries } from './cjs-registries.ts';
import { Scope } from './kept-values.ts';
import { hasSetter } from './makers.ts';
import type { Make } from './makers.ts';
import { Placement, variablesOf } from './placement.ts';

type New = NodeOf<'NewExpression'>;

/** The one `new Name(…)` that a statement runs outside any function. */
function madeIn(statement: Node): New | undefined {
  const found: New[] = [];
  const pending = [statement];
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    if (node.type === 'NewExpression' && node.callee.type === 'Identifier') {
      found.push(node);
    }
    if (!isFunction(node)) {
      pushChildNodes(pending, node);
    }
  }
  return found.length === 1 ? found[0] : undefined;
}

/** The mention of a function that the statement runs, without the instance that the function can read. */
const runKey = (name: string): string => `run:${name}`;

/** The functions that read a store, or `undefined` when other code of the module can read it. */
function readersOf(
  { shape }: ShapeBuilder,
  statement: Unit,
  stores: ReadonlySet<string>,
  variables: ReadonlyMap<string, Node>,
): Set<string> | undefined {
  const readers = new Set<string>();
  const declarations = new Set([...stores].map(name => variables.get(name)?.start));
  for (const unit of shape.units) {
    if (unit === statement || declarations.has(unit.start)) {
      continue;
    }
    const roots = rootNames(unit);
    if ([...stores].some(name => roots.has(name))) {
      if (unit.name === undefined) {
        return undefined;
      }
      readers.add(unit.name);
    }
  }
  const exported = [...shape.exports.values()].some(
    source => 'local' in source && stores.has(source.local),
  );
  return exported ? undefined : readers;
}

/**
 * Lets the methods of an instance wait, when a statement makes the instance at load and the module
 * only keeps it, as in `if (get() === undefined) set(new Agent());`. The constructor runs at load.
 * The rest of the class counts with the functions that read where the instance is kept.
 */
export function addKeptInstances(builder: ShapeBuilder, body: readonly Node[]): void {
  const { shape } = builder;
  addRegistries(builder, body);
  if (shape.makers.size > 0 && hasSetter(body)) {
    // A constructor that writes into the instance can run the setter.
    shape.makers.clear();
  }
  for (const statement of body) {
    const made =
      statement.type === 'IfStatement' || statement.type === 'ExpressionStatement'
        ? madeIn(statement)
        : undefined;
    const unit = shape.units.find(
      item => item.start === statement.start && item.end === statement.end,
    );
    if (made?.callee.type !== 'Identifier' || unit === undefined || unit.name !== undefined) {
      continue;
    }
    const { name } = made.callee;
    const placement = new Placement(statement, body);
    if (new Scope(statement).mentions(name).length !== 1 || !placement.follow(made)) {
      continue;
    }
    const readers = readersOf(builder, unit, placement.stores, variablesOf(body));
    if (readers === undefined) {
      continue;
    }
    const mentions = new Set(unit.mentions);
    mentions.delete(name);
    mentions.add(
      keptMention(builder, made, { name, into: placement.into, reads: placement.reads }),
    );
    for (const run of placement.runs.keys()) {
      if (mentions.delete(run)) {
        mentions.add(runKey(run));
        const units = [...(shape.declared.get(run) ?? [])];
        shape.declared.set(runKey(run), units);
        // A function declaration mentions its own name, which is no read of the instance.
        for (const item of units) {
          item.mentions.delete(run);
        }
      }
    }
    unit.mentions = mentions;
    for (const reader of readers) {
      builder.span(statement.end, statement.end, reader, new Set([name]));
    }
  }
}

function keptMention({ shape }: ShapeBuilder, made: Node, make: Make): string {
  const mention = `make:${made.start}`;
  shape.makes.set(mention, make);
  return mention;
}

/** An export that is an instance, as in `exports.caches = new CacheStorage()`, keeps it until the export is used. */
export function addKeptExport(builder: ShapeBuilder, unit: Unit, key: string, value: New): void {
  if (value.callee.type !== 'Identifier') {
    return;
  }
  const { name } = value.callee;
  if (new Scope(value).mentions(name).length !== 1) {
    return;
  }
  unit.mentions.delete(name);
  unit.mentions.add(keptMention(builder, value, { name, into: [], reads: new Set() }));
  builder.span(value.end, value.end, key, new Set([name]));
}
