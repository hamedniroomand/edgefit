import type { Node } from 'oxc-parser';

import { isFunction, staticKey, strip } from '@/extract/ast.ts';
import type { FunctionNode } from '@/extract/ast.ts';

import { mentionsIn } from './builder.ts';
import type { ShapeBuilder, Unit } from './builder.ts';
import type { Call } from './cjs-forms.ts';
import { Scope } from './kept-values.ts';
import { deepMention, deepReadOf, memberMention } from './mentions.ts';
import { noteWrites } from './registry-uses.ts';
import { thisReads } from './this-reads.ts';

/** A top-level `const name = { … }`, which other modules can add to and read from. */
export interface Registry {
  /** Where the declaration starts. */
  start: number;
  /** The members that are an object of their own without accessors, as `handlers` in `{ handlers: {} }`. */
  members: ReadonlySet<string>;
  /** The parameters that a function of the object only keeps, by its text `name.member`. */
  keeps: ReadonlyMap<string, ReadonlySet<number>>;
}

/** `registry.handlers.open = value` at the top level, where the module imports `registry` and the value holds functions. */
export interface RegistryWrite {
  /** The local name of the object, and the member that the write goes into. */
  local: string;
  member: string;
  key: string;
  /** The name of the unit with the functions. */
  unit: string;
  /** The functions of imported objects that get the value, and the parameter that holds it. */
  callers: { local: string; member: string; index: number }[];
}

/** The name of the unit for the functions of a `RegistryWrite`. A module is asked for it when used code reads the key. */
const unitKey = (write: Node): string => `key:${write.start}`;

/** Whether what is asked of a module is the unit of a `RegistryWrite`. */
export const isUnitKey = (name: string): boolean => name.startsWith('key:');

const comparisons = new Set(['<', '>', '<=', '>=', '===', '!==']);

/** `list.sort((a, b) => a.key > b.key ? 1 : -1)`, which only compares members of the items. */
function onlySorts(list: Node, scope: Scope): boolean {
  const { parent: member, inner } = scope.outer(list);
  const call = member === undefined ? undefined : scope.outer(member).parent;
  if (
    member?.type !== 'MemberExpression' ||
    member.object !== inner ||
    staticKey(member.property, member.computed) !== 'sort' ||
    call?.type !== 'CallExpression' ||
    call.arguments.length !== 1 ||
    scope.outer(call).parent?.type !== 'ExpressionStatement'
  ) {
    return false;
  }
  const compare = call.arguments[0];
  if (compare === undefined || !isFunction(compare)) {
    return false;
  }
  const inside = new Scope(compare);
  return compare.params.every(
    param =>
      param.type === 'Identifier' &&
      inside.mentions(param.name).every(node => {
        const { parent } = inside.outer(node);
        const test = parent === undefined ? undefined : inside.outer(parent).parent;
        return (
          node === param ||
          (parent?.type === 'MemberExpression' &&
            parent.object === node &&
            test?.type === 'BinaryExpression' &&
            comparisons.has(test.operator))
        );
      }),
  );
}

/** Whether the mention is in a function that the outer function returns, which does not run yet. */
function inReturned(node: Node, scope: Scope): boolean {
  const holder = scope.holder(node);
  return holder !== undefined && scope.outer(holder).parent?.type === 'ReturnStatement';
}

/**
 * The parameters of a function that hold a list of plain objects which the function only sorts
 * and keeps for the function that it returns.
 */
function keptLists(fn: FunctionNode): Set<number> {
  const kept = new Set<number>();
  const scope = new Scope(fn);
  if (fn.async || fn.generator || scope.mentions('arguments').length > 0) {
    return kept;
  }
  for (const [index, param] of fn.params.entries()) {
    if (
      param.type === 'Identifier' &&
      scope
        .mentions(param.name)
        .every(node => node === param || inReturned(node, scope) || onlySorts(node, scope))
    ) {
      kept.add(index);
    }
  }
  return kept;
}

/** The members of an object literal that are an object without accessors and spreads. */
function plainMembers(object: Node): Set<string> {
  const members = new Set<string>();
  for (const property of object.type === 'ObjectExpression' ? object.properties : []) {
    const key =
      property.type === 'Property' ? staticKey(property.key, property.computed) : undefined;
    const value = property.type === 'Property' ? strip(property.value) : undefined;
    if (
      key !== undefined &&
      value?.type === 'ObjectExpression' &&
      value.properties.every(item => item.type === 'Property' && item.kind === 'init')
    ) {
      members.add(key);
    }
  }
  return members;
}

function assignmentOf(statement: Node): { left: Node; right: Node } | undefined {
  const node = statement.type === 'ExpressionStatement' ? strip(statement.expression) : undefined;
  return node?.type === 'AssignmentExpression' && node.operator === '='
    ? { left: strip(node.left), right: strip(node.right) }
    : undefined;
}

/** Notes the objects of the module that other modules can use as a registry. */
function addDeclared({ shape }: ShapeBuilder, body: readonly Node[]): void {
  const keeps = new Map<string, Set<number>>();
  for (const statement of body) {
    for (const node of statement.type === 'VariableDeclaration' ? statement.declarations : []) {
      const members = node.init === null ? undefined : plainMembers(strip(node.init));
      if (node.id.type === 'Identifier' && members !== undefined && members.size > 0) {
        shape.registries.set(node.id.name, { start: node.start, members, keeps });
      }
    }
  }
  if (shape.registries.size === 0) {
    return;
  }
  const { writes } = shape.registryUses;
  for (const { left, right } of body.flatMap(statement => assignmentOf(statement) ?? [])) {
    const member = memberMention(left);
    if (member !== undefined && writes.get(member) === 1 && isFunction(right)) {
      keeps.set(member, keptLists(right));
    }
  }
}

/** The functions in the value of a write, apart from what runs when the module loads. */
class HeldFunctions {
  public readonly functions: Node[] = [];
  public readonly callers: RegistryWrite['callers'] = [];
  public readonly runs = new Set<string>();
  readonly #imports: ReadonlyMap<string, unknown>;

  public constructor(imports: ReadonlyMap<string, unknown>) {
    this.#imports = imports;
  }

  /** Reads `registry.make([{ run: () => … }])`, and calls like it in the values. */
  public read(call: Call): void {
    const member = memberMention(strip(call.callee));
    const [local] = member?.split('.', 1) ?? [];
    if (
      member === undefined ||
      local === undefined ||
      !this.#imports.has(local) ||
      call.arguments.some(argument => argument.type === 'SpreadElement')
    ) {
      mentionsIn(call, this.runs);
      return;
    }
    this.runs.add(member);
    for (const [index, argument] of call.arguments.entries()) {
      const count = this.functions.length;
      for (const item of argument.type === 'ArrayExpression' ? argument.elements : [argument]) {
        this.#item(item, argument.type === 'ArrayExpression');
      }
      if (this.functions.length > count) {
        this.callers.push({ local, member, index });
      }
    }
  }

  #item(item: Node | null, listed: boolean): void {
    if (!listed || item?.type !== 'ObjectExpression') {
      if (item !== null) {
        mentionsIn(item, this.runs);
      }
      return;
    }
    for (const property of item.properties) {
      const value =
        property.type === 'Property' && property.kind === 'init' && !property.computed
          ? strip(property.value)
          : property;
      if (isFunction(value)) {
        this.functions.push(value);
      } else if (value.type === 'CallExpression') {
        this.read(value);
      } else {
        mentionsIn(value, this.runs);
      }
    }
  }
}

/** Moves the functions of the value to a unit of their own, and gives the write when there are any. */
function splitValue(
  builder: ShapeBuilder,
  unit: Unit,
  value: Node,
  name: string,
): HeldFunctions | undefined {
  const held = new HeldFunctions(builder.shape.imports);
  if (isFunction(value)) {
    builder.span(value.start, unit.end, name, mentionsIn(value));
    unit.end = value.start;
    return held;
  }
  if (value.type !== 'CallExpression') {
    return undefined;
  }
  held.read(value);
  if (held.functions.length === 0) {
    return undefined;
  }
  const { end } = unit;
  let last = unit;
  for (const fn of held.functions) {
    last.end = fn.start;
    builder.span(fn.start, fn.end, name, mentionsIn(fn));
    // The code after the function runs when the module loads, and `unit` holds what it mentions.
    last = builder.span(fn.end, end, undefined, new Set());
  }
  return held;
}

/**
 * Lets the functions that a module adds to a registry of another module wait, as in
 * `registry.handlers.open = function () { … }`, until used code reads the key. The rest of the
 * statement runs when the module loads. `Registries` says whether every read can be seen.
 */
export function addRegistries(builder: ShapeBuilder, body: readonly Node[]): void {
  const { shape } = builder;
  noteWrites(shape.registryUses, body);
  addDeclared(builder, body);
  for (const statement of body) {
    const assignment = assignmentOf(statement);
    const target = assignment === undefined ? undefined : deepReadOf(assignment.left);
    const [local = '', member = ''] = target?.member.split('.') ?? [];
    if (
      assignment === undefined ||
      target === undefined ||
      !shape.imports.has(local) ||
      thisReads(statement).size > 0
    ) {
      continue;
    }
    const unit = shape.units.find(
      item => item.start === statement.start && item.end === statement.end,
    );
    const name = unitKey(statement);
    const held =
      unit === undefined || unit.name !== undefined
        ? undefined
        : splitValue(builder, unit, assignment.right, name);
    if (unit !== undefined && held !== undefined) {
      // The object is used, and the write is no read of a key.
      unit.mentions = held.runs.add(deepMention({ member: target.member, key: '\0' }));
      const { callers } = held;
      shape.registryWrites.push({ local, member, key: target.key, unit: name, callers });
    }
  }
}
