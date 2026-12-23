import { isUnitKey } from './cjs-registries.ts';
import type { RegistryWrite } from './cjs-registries.ts';
import { madeName, makeKey } from './class-units.ts';
import type { Make } from './makers.ts';
import { deepRead } from './mentions.ts';
import type { ExportSource, ModuleShape, Unit } from './shape.ts';

/** The export names asked of a module, or `all` when any of them may be used. */
export type Demand = Set<string> | 'all';

function merge(asks: Map<string, Demand>, specifier: string, names: Demand): void {
  const current = asks.get(specifier);
  if (current !== 'all') {
    asks.set(specifier, names === 'all' ? 'all' : new Set([...(current ?? []), ...names]));
  }
}

/** What using something that stands for `source` asks of the module it comes from. */
function askOf(source: { specifier: string; imported: string }): [string, Demand] {
  return [source.specifier, source.imported === '*' ? 'all' : new Set([source.imported])];
}

/** What the other modules of the graph say about the code of a module. */
export interface GraphRules {
  /** Whether the instance that the module makes is only kept, so none of its methods run. */
  onlyKept: (make: Make) => boolean;
  /** Whether the functions that the module adds to an object of another module wait for a read of the key. */
  waits: (write: RegistryWrite) => boolean;
}

interface Analysis {
  live: Set<Unit>;
  /** What the module asks of the modules it imports, by specifier. */
  asks: Map<string, Demand>;
}

/** The units of a module that are used, found by following the names that used code mentions. */
class Analyzer {
  public readonly live = new Set<Unit>();
  public readonly asks = new Map<string, Demand>();
  readonly #shape: ModuleShape;
  readonly #rules: GraphRules;
  readonly #pending: string[] = [];
  readonly #seen = new Set<string>();

  public constructor(shape: ModuleShape, rules: GraphRules) {
    this.#shape = shape;
    this.#rules = rules;
  }

  public use(name: string): void {
    if (!this.#seen.has(name)) {
      this.#seen.add(name);
      this.#pending.push(name);
    }
  }

  public keep(unit: Unit): void {
    if (!this.live.has(unit)) {
      this.live.add(unit);
      for (const name of unit.mentions) {
        this.use(name);
      }
    }
  }

  public route(source: ExportSource | undefined): void {
    if (source !== undefined && 'local' in source) {
      this.use(source.local);
    } else if (source !== undefined) {
      merge(this.asks, ...askOf(source));
    }
  }

  /** Routes an export whose class is only made. */
  public routeMade(source: ExportSource | undefined): void {
    if (source !== undefined && 'local' in source) {
      this.use(makeKey(source.local));
    } else {
      this.route(source);
    }
  }

  /** Follows every name used so far to the units that declare it and the modules it comes from. */
  public settle(): void {
    for (let name = this.#pending.pop(); name !== undefined; name = this.#pending.pop()) {
      this.#follow(name);
    }
  }

  #keepDeclared(name: string): void {
    for (const unit of this.#shape.declared.get(name) ?? []) {
      this.keep(unit);
    }
  }

  #follow(name: string): void {
    if (name === 'this') {
      // In CommonJS, a use of `this` that cannot be read can be a use of any export.
      for (const source of this.#shape.exports.values()) {
        this.route(source);
      }
      for (const star of this.#shape.stars) {
        merge(this.asks, star, 'all');
      }
      return;
    }
    const deep = deepRead(name);
    if (deep !== undefined) {
      this.use(deep.member);
      return;
    }
    const dot = name.indexOf('.');
    if (dot > 0) {
      // `object.member`: of a module imported as a whole, only that member is used.
      const object = name.slice(0, dot);
      const source = this.#shape.imports.get(object);
      if (source?.imported === '*' && this.#shape.bindings.has(object)) {
        this.#keepDeclared(object);
        merge(this.asks, source.specifier, new Set([name.slice(dot + 1)]));
      } else {
        this.use(object);
      }
      return;
    }
    this.#keepDeclared(name);
    if (this.#followMade(name)) {
      return;
    }
    const source = this.#shape.imports.get(name);
    if (source !== undefined) {
      merge(this.asks, ...askOf(source));
    }
  }

  /**
   * Follows the mention of an instance that is only kept: what `new Name()` runs counts, without
   * the methods. When a constructor can run a method, all of the class counts.
   */
  #followMade(name: string): boolean {
    const kept = this.#shape.makes.get(name);
    const made = kept?.name ?? madeName(name);
    if (made === undefined) {
      return false;
    }
    const source = this.#shape.imports.get(made);
    if (!this.#rules.onlyKept(kept ?? { name: made, into: [], reads: new Set() })) {
      this.use(made);
    } else if (source !== undefined) {
      merge(this.asks, source.specifier, new Set([makeKey(source.imported)]));
    } else if (kept !== undefined) {
      this.use(makeKey(made));
    }
    return true;
  }
}

/** Whether the name that is asked of a module is one of its exports, and not a part of its code. */
const isExportName = (name: string): boolean => madeName(name) === undefined && !isUnitKey(name);

/** Which units of a module are used, given the exports asked of it, and what they ask in turn. */
export function analyze(shape: ModuleShape, asked: Demand, rules: GraphRules): Analysis {
  // A CommonJS module without a true `__esModule` mark is its own `default` export: all of it.
  const demand =
    asked !== 'all' && asked.has('default') && shape.commonJs && !shape.esModule ? 'all' : asked;
  const analyzer = new Analyzer(shape, rules);
  // Code that runs when the module loads is always used.
  for (const unit of shape.units) {
    if (unit.name === undefined) {
      analyzer.keep(unit);
    }
  }
  for (const name of demand === 'all' ? shape.exports.keys() : demand) {
    const made = madeName(name);
    if (isUnitKey(name)) {
      analyzer.use(name);
    } else if (made === undefined) {
      analyzer.route(shape.exports.get(name));
    } else {
      analyzer.routeMade(made === '*' ? shape.moduleExports : shape.exports.get(made));
    }
  }
  const used = demand === 'all' || [...demand].some(name => isExportName(name));
  for (const write of shape.registryWrites) {
    // Code that uses the module can also use what the module adds to other objects.
    if (used || !rules.waits(write)) {
      analyzer.use(write.unit);
    }
  }
  if (shape.moduleExports !== undefined && used) {
    analyzer.route(shape.moduleExports);
  }
  for (const star of shape.stars) {
    merge(analyzer.asks, star, demand);
  }
  analyzer.settle();
  return { live: analyzer.live, asks: analyzer.asks };
}
