import type { ModuleGraph } from '@/resolve/graph.ts';

import type { Make, Maker } from './makers.ts';
import type { ModuleShape } from './shape.ts';

/** The `EventEmitter` constructor of Node.js runs no method of a class that extends it. */
const emitterModules = new Set(['node:events', 'events']);
const emitterNames = new Set(['*', 'default', 'EventEmitter']);
/** The global classes whose constructor runs no method of a class that extends them. */
const plainGlobals = new Set(['Error', 'EventTarget', 'Object']);

type Found = { file: string; local: string };

/** Follows a class through the modules, to tell whether `new Name()` runs a method of the instance. */
export class Instances {
  readonly #graph: ModuleGraph;
  readonly #shapes: ReadonlyMap<string, ModuleShape>;

  public constructor(graph: ModuleGraph, shapes: ReadonlyMap<string, ModuleShape>) {
    this.#graph = graph;
    this.#shapes = shapes;
  }

  /** Whether the instance is only kept, so its methods wait for the code that reads it. */
  public onlyKept(file: string, make: Make): boolean {
    const own = this.#chain({ file, local: make.name });
    if (own === undefined) {
      return false;
    }
    const chains = [own];
    const reads = [...make.reads];
    for (const { name, index } of make.into) {
      const chain = this.#chain({ file, local: name });
      const read = chain?.[0]?.keeps.get(index);
      if (chain === undefined || read === undefined) {
        return false;
      }
      chains.push(chain);
      reads.push(...read);
    }
    return chains.flat().every(maker => reads.every(key => !maker.getters.has(key)));
  }

  /** The class and the classes that it extends, or `undefined` when one of them can run a method. */
  #chain(from: Found): Maker[] | undefined {
    const makers: Maker[] = [];
    const seen = new Set<string>();
    for (let at: Found | undefined = from; ;) {
      const found: Found | undefined = this.resolve(at, seen);
      const maker: Maker | undefined =
        found === undefined ? undefined : this.#shapes.get(found.file)?.makers.get(found.local);
      if (found === undefined || maker === undefined) {
        return undefined;
      }
      makers.push(maker);
      if (maker.parent === undefined || this.#isPlain(found.file, maker.parent)) {
        return makers;
      }
      at = { file: found.file, local: maker.parent };
    }
  }

  /** Whether the name is a class of the runtime that runs no method of a class that extends it. */
  #isPlain(file: string, name: string): boolean {
    const shape = this.#shapes.get(file);
    const source = shape?.imports.get(name);
    if (source === undefined) {
      return shape?.declared.has(name) === false && plainGlobals.has(name);
    }
    return (
      emitterModules.has(source.specifier) &&
      emitterNames.has(source.imported) &&
      this.#linked(file, source.specifier) === undefined
    );
  }

  #linked(file: string, specifier: string): string | undefined {
    return this.#graph.modules
      .get(file)
      ?.links.find(link => link.kind === 'require-call' && link.original === specifier)?.path;
  }

  /** The module that declares the class that a name stands for. */
  public resolve(from: Found, seen = new Set<string>()): Found | undefined {
    let at = from;
    for (;;) {
      const { file, local } = at;
      const shape = this.#shapes.get(file);
      if (shape?.traceable !== true || seen.has(`${file}\0${local}`)) {
        return undefined;
      }
      seen.add(`${file}\0${local}`);
      const source = shape.imports.get(local);
      if (source === undefined) {
        return at;
      }
      const target = this.#linked(file, source.specifier);
      const exported = target === undefined ? undefined : this.#shapes.get(target);
      const given =
        source.imported === '*' ? exported?.moduleExports : exported?.exports.get(source.imported);
      if (target === undefined || given === undefined || !('local' in given)) {
        return undefined;
      }
      at = { file: target, local: given.local };
    }
  }
}
