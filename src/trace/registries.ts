import type { GraphModule, ModuleGraph } from '@/resolve/graph.ts';

import type { RegistryWrite } from './cjs-registries.ts';
import type { Instances } from './instances.ts';
import { deepRead } from './mentions.ts';
import type { ModuleShape, Unit } from './shape.ts';

type Write = RegistryWrite & { file: string };
type Shapes = ReadonlyMap<string, ModuleShape>;

/** Whether a unit names the object itself, and not only a member of it. */
function namesWhole(shape: ModuleShape, local: string): boolean {
  return (
    shape.units.some(unit => unit.mentions.has(local)) ||
    [...shape.exports.values()].some(source => 'local' in source && source.local === local)
  );
}

/** Whether the module changes the object, other than by a write into one of its members. */
const changes = ({ registryUses }: ModuleShape, local: string): boolean =>
  registryUses.thisIn.has(local) ||
  registryUses.givenOther.has(local) ||
  [...registryUses.writes.keys()].some(member => member.startsWith(`${local}.`));

/** Whether the module reads one of the names from the whole module that a local name holds. */
const readsAny = (shape: ModuleShape, local: string, names: ReadonlySet<string>): boolean =>
  shape.units.some(unit =>
    [...unit.mentions].some(mention => {
      const member = deepRead(mention)?.member ?? mention;
      return [...names].some(name => member === `${local}.${name}`);
    }),
  );

/** Whether a module can pass on or change the object that another module exports under one of the names. */
function passesOn(
  shape: ModuleShape | undefined,
  link: GraphModule['links'][number],
  names: ReadonlySet<string>,
): boolean {
  const specifier = link.original;
  if (
    shape?.traceable !== true ||
    specifier === undefined ||
    link.kind !== 'require-call' ||
    !(shape.specifiers.has(specifier) || shape.registryUses.required.has(specifier)) ||
    shape.registryUses.unread.has(specifier) ||
    shape.stars.includes(specifier)
  ) {
    return true;
  }
  const again = [...shape.exports.values()].some(
    source =>
      'specifier' in source &&
      source.specifier === specifier &&
      (source.imported === '*' || names.has(source.imported)),
  );
  return (
    again ||
    [...shape.imports].some(([local, source]) => {
      if (source.specifier !== specifier) {
        return false;
      }
      return source.imported === '*'
        ? namesWhole(shape, local) || readsAny(shape, local, names)
        : names.has(source.imported) && (namesWhole(shape, local) || changes(shape, local));
    })
  );
}

/**
 * The objects that modules add functions to, as in `registry.handlers.open = function () { … }`.
 * When every use of the object can be seen, such a function waits until used code reads its key.
 */
export class Registries {
  readonly #graph: ModuleGraph;
  readonly #shapes: Shapes;
  readonly #instances: Instances;
  /** The writes that wait, by the file and the local name of the object. */
  readonly #writes = new Map<string, Write[]>();
  readonly #waiting = new Set<RegistryWrite>();
  /** For each file, the object that a local name stands for, or `undefined` for another name. */
  readonly #owners = new Map<string, string | undefined>();

  public constructor(graph: ModuleGraph, shapes: Shapes, instances: Instances) {
    this.#graph = graph;
    this.#shapes = shapes;
    this.#instances = instances;
    const given = this.#givenOther();
    const seen = new Map<string, boolean>();
    for (const [file, shape] of shapes) {
      for (const write of shape.registryWrites) {
        const owner = this.#ownerOf(file, write.local);
        if (owner === undefined) {
          continue;
        }
        const hidden = seen.get(owner) ?? this.#isHidden(owner);
        seen.set(owner, hidden);
        if (
          hidden &&
          this.#registry(owner)?.members.has(write.member) === true &&
          !given.has(`${owner}\0${write.member}`) &&
          this.#keeps(file, write)
        ) {
          this.#waiting.add(write);
          this.#writes.set(owner, [...(this.#writes.get(owner) ?? []), { ...write, file }]);
        }
      }
    }
  }

  /** Whether the functions of the write wait until used code reads the key. */
  public waits(write: RegistryWrite): boolean {
    return this.#waiting.has(write);
  }

  /** The writes whose key the units read, or whose member they use in a way that can read any key. */
  public readBy(file: string, units: Iterable<Unit>): Write[] {
    if (this.#writes.size === 0) {
      return [];
    }
    const found = this.#readFromRequire(file);
    for (const { mentions } of units) {
      for (const mention of mentions) {
        const deep = deepRead(mention);
        const [local, member, ...rest] = (deep?.member ?? mention).split('.');
        if (local === undefined || member === undefined || rest.length > 0) {
          continue;
        }
        const writes = this.#writes.get(this.#ownerOf(file, local) ?? '') ?? [];
        found.push(
          ...writes.filter(
            write => write.member === member && (deep === undefined || write.key === deep.key),
          ),
        );
      }
    }
    return found;
  }

  /** The members, by object, that get a function from elsewhere, whose `this` can read any key. */
  #givenOther(): Set<string> {
    const given = new Set<string>();
    if (![...this.#shapes.values()].some(shape => shape.registryWrites.length > 0)) {
      return given;
    }
    for (const [file, { registryUses }] of this.#shapes) {
      for (const text of registryUses.givenOther) {
        const [local = '', member] = text.split('.');
        const owner = member === undefined ? undefined : this.#ownerOf(file, local);
        if (owner !== undefined && member !== undefined) {
          given.add(`${owner}\0${member}`);
        }
      }
    }
    return given;
  }

  /** The writes that `require('s').registry.member.key` reads anywhere in the file. */
  #readFromRequire(file: string): Write[] {
    const { required } = this.#shapes.get(file)?.registryUses ?? {};
    return [...(required ?? [])].flatMap(([specifier, reads]) => {
      const path = this.#graph.modules
        .get(file)
        ?.links.find(link => link.original === specifier)?.path;
      return reads.flatMap(({ name, member, key }) => {
        const source = this.#shapes.get(path ?? '')?.exports.get(name);
        const local = source !== undefined && 'local' in source ? source.local : '';
        return (this.#writes.get(`${path ?? ''}\0${local}`) ?? []).filter(
          write => write.member === member && write.key === key,
        );
      });
    });
  }

  #ownerOf(file: string, local: string): string | undefined {
    const key = `${file}\0${local}`;
    if (!this.#owners.has(key)) {
      const found = this.#instances.resolve({ file, local });
      const known =
        found !== undefined && this.#shapes.get(found.file)?.registries.has(found.local) === true;
      this.#owners.set(key, known ? `${found.file}\0${found.local}` : undefined);
    }
    return this.#owners.get(key);
  }

  #registry(owner: string): ReturnType<ModuleShape['registries']['get']> {
    const [file = '', local = ''] = owner.split('\0');
    return this.#shapes.get(file)?.registries.get(local);
  }

  /** Whether the functions that get the value only keep it. */
  #keeps(file: string, write: RegistryWrite): boolean {
    return write.callers.every(({ local, member, index }) => {
      const owner = this.#ownerOf(file, local);
      const [, name = ''] = owner?.split('\0') ?? [];
      const text = `${name}.${member.slice(local.length + 1)}`;
      return owner !== undefined && this.#registry(owner)?.keeps.get(text)?.has(index) === true;
    });
  }

  /** Whether each module that can get the object only reads and writes its members. */
  #isHidden(owner: string): boolean {
    const [file = '', local = ''] = owner.split('\0');
    const shape = this.#shapes.get(file);
    if (
      shape === undefined ||
      this.#graph.entries.includes(file) ||
      shape.moduleExports !== undefined ||
      shape.registryUses.thisIn.has(local) ||
      shape.registryUses.givenOther.has(local) ||
      shape.units.some(
        unit => unit.start !== shape.registries.get(local)?.start && unit.mentions.has(local),
      )
    ) {
      return false;
    }
    const names = new Set(
      [...shape.exports].flatMap(([name, source]) =>
        'local' in source && source.local === local ? [name] : [],
      ),
    );
    return [...this.#graph.modules].every(([other, { links }]) =>
      links.every(link => link.path !== file || !passesOn(this.#shapes.get(other), link, names)),
    );
  }
}
