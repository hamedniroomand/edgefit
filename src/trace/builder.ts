import type { Node } from 'oxc-parser';

import { childNodes } from '@/extract/ast.ts';
import type { NodeOf } from '@/extract/ast.ts';

import type { Registry, RegistryWrite } from './cjs-registries.ts';
import type { DynamicImports } from './dynamic-imports.ts';
import type { Make, Maker } from './makers.ts';
import { mentionsIn } from './mentions.ts';
import { noRegistryUses } from './registry-uses.ts';
import type { RegistryUses } from './registry-uses.ts';
import { thisReads } from './this-reads.ts';

export { mentionsIn } from './mentions.ts';

/**
 * A top-level piece of a module. Code that runs when the module loads has no `name`. A function
 * or class that does nothing until it is used has one, and only counts once something uses it.
 */
export interface Unit {
  start: number;
  end: number;
  name: string | undefined;
  /**
   * Every name the code mentions, which is more than the names it uses. A member read from a
   * plain name is `name.member`, so what is asked of an imported module can be told apart.
   */
  mentions: Set<string>;
}

/** What an export stands for: a name in this module, or something another module exports. */
export type ExportSource = { local: string } | { specifier: string; imported: string };

export interface ModuleShape {
  /** False when the exports cannot be told apart. All of the module counts. */
  traceable: boolean;
  /** Whether the module is CommonJS, so its `default` export is all of what it exports. */
  commonJs: boolean;
  /** Whether the object that a CommonJS module exports at the end has an `__esModule` mark that is true, so it has a `default` export of its own. A node-mode importer does not use this mark. */
  esModule: boolean;
  /** In source order. They never overlap. */
  units: Unit[];
  /** The lazy units by the name they declare. */
  declared: Map<string, Unit[]>;
  /**
   * What each imported local name takes from its module: a name, `default`, or `*` for all. A
   * `*` is asked for only the members that are read from it, unless it is used as a whole.
   */
  imports: Map<string, { specifier: string; imported: string }>;
  /** The local names that hold a `require`d module, which only asks for the members read from it. */
  bindings: Set<string>;
  /** Every specifier a static `import` or `export … from` names. */
  specifiers: Set<string>;
  exports: Map<string, ExportSource>;
  /** The function or class that `module.exports` is set to. Anything asked of the module keeps it. */
  moduleExports?: { local: string };
  /** The modules `export * from` re-exports. */
  stars: string[];
  /** What the module asks of each file it loads with `import('literal')`. */
  dynamicImports: DynamicImports;
  /** What the module asks of each file it loads with `require('literal')`. */
  requires: DynamicImports;
  /** The specifiers that some `require` loads without binding or destructuring the result directly. */
  unboundRequires: Set<string>;
  /** The specifiers that a `require` outside any function loads, so the file runs when this module loads. */
  eagerRequires: Set<string>;
  /** The classes whose constructor only fills the instance, by local name. */
  makers: Map<string, Maker>;
  /** The instances that the module makes at load and only keeps, by the mention that stands for each. */
  makes: Map<string, Make>;
  /** The objects of the module that other modules can add functions to, by local name. */
  registries: Map<string, Registry>;
  registryWrites: RegistryWrite[];
  registryUses: RegistryUses;
}

function hasDecorator(node: Node): boolean {
  return node.type === 'Decorator' || childNodes(node).some(child => hasDecorator(child));
}

/** A name or a chain of names, such as `kName` or `Symbol.iterator`, which only reads a value. */
function isPlainKey(node: Node): boolean {
  return (
    node.type === 'Identifier' ||
    (node.type === 'MemberExpression' &&
      !node.computed &&
      node.property.type === 'Identifier' &&
      isPlainKey(node.object))
  );
}

/** Whether evaluating the class only defines it, so nothing runs until it is used. */
export function isLazyClass(node: NodeOf<'ClassDeclaration' | 'ClassExpression'>): boolean {
  const { superClass } = node;
  const plainSuper =
    superClass === null ||
    superClass.type === 'Identifier' ||
    (superClass.type === 'MemberExpression' && !superClass.computed);
  return (
    plainSuper &&
    !hasDecorator(node) &&
    node.body.body.every(
      member =>
        member.type === 'TSIndexSignature' ||
        (member.type !== 'StaticBlock' &&
          (!member.computed || isPlainKey(member.key)) &&
          (member.type === 'MethodDefinition' || !member.static)),
    )
  );
}

export class ShapeBuilder {
  public readonly shape: ModuleShape = {
    traceable: true,
    commonJs: false,
    esModule: false,
    units: [],
    declared: new Map(),
    imports: new Map(),
    bindings: new Set(),
    specifiers: new Set(),
    exports: new Map(),
    stars: [],
    dynamicImports: new Map(),
    requires: new Map(),
    unboundRequires: new Set(),
    eagerRequires: new Set(),
    makers: new Map(),
    makes: new Map(),
    registries: new Map(),
    registryWrites: [],
    registryUses: noRegistryUses(),
  };

  public unit(node: Node, name?: string, mentions?: Set<string>): void {
    this.span(node.start, node.end, name, this.withThis(node, mentions));
  }

  /** What the code mentions. `this` can be the exports of a CommonJS module, and `thisReads` says which reads count. */
  public withThis(node: Node, mentions = mentionsIn(node)): Set<string> {
    for (const read of this.shape.commonJs ? thisReads(node) : []) {
      mentions.add(read);
    }
    return mentions;
  }

  /** A unit for a part of the source that is not one node. */
  public span(start: number, end: number, name: string | undefined, mentions: Set<string>): Unit {
    const unit: Unit = { start, end, name, mentions };
    this.shape.units.push(unit);
    if (name !== undefined) {
      this.shape.declared.set(name, [...(this.shape.declared.get(name) ?? []), unit]);
    }
    return unit;
  }

  /** A statement that holds no code of its own to run or to use. */
  public bare(node: Node): void {
    this.unit(node, undefined, new Set());
  }

  public export(name: string, source: ExportSource): void {
    this.shape.exports.set(name, source);
  }

  public importFrom(specifier: string): void {
    this.shape.specifiers.add(specifier);
  }
}

/** Whether the unit is a part of what the name declares, also of what `new name()` runs. */
export function declares(shape: ModuleShape, name: string, unit: Unit): boolean {
  return [name, `new:${name}`].some(key => shape.declared.get(key)?.includes(unit) === true);
}

/** The name at the start of a mention: `a` of `a.b`, and of `.a.b.key` that `deepMention` gives. */
const rootOf = (mention: string): string =>
  (mention.startsWith('.') ? mention.slice(1) : mention).split('.', 1)[0] ?? mention;

/** The plain names a unit mentions, without the member that is read from them. */
export function rootNames(unit: Unit): Set<string> {
  return new Set([...unit.mentions].map(name => rootOf(name)));
}

/**
 * Whether a write of an export keeps what it stood for: it is the first write, or it gives the same
 * local name or import. Inline functions and values all file under `export:name`, so each of them
 * keeps its own unit. Any other second write replaces the first value, which load-time code between
 * the writes can still have read.
 */
export function sameSource(
  before: ExportSource | undefined,
  after: ExportSource | undefined,
): boolean {
  if (before === undefined || after === undefined) {
    return true;
  }
  return 'local' in before
    ? 'local' in after && before.local === after.local
    : !('local' in after) &&
        before.specifier === after.specifier &&
        before.imported === after.imported;
}
