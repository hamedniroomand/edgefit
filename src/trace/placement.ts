import type { Node } from 'oxc-parser';

import { isSymbolKey, strip } from '@/extract/ast.ts';
import type { FunctionNode } from '@/extract/ast.ts';
import { namesSetAgain } from '@/extract/set-again.ts';

import { isName } from './cjs-forms.ts';
import { Scope, onlyKeeps } from './kept-values.ts';
import type { Keeper } from './kept-values.ts';
import type { Make } from './makers.ts';

/** The top-level functions that nothing sets again, by name. A call of an async function or a generator gives another value. */
function functionsOf(body: readonly Node[]): Map<string, FunctionNode> {
  const again = namesSetAgain(body);
  const functions = new Map<string, FunctionNode>();
  for (const node of body) {
    if (
      node.type === 'FunctionDeclaration' &&
      node.id !== null &&
      !node.async &&
      !node.generator &&
      !again.has(node.id.name)
    ) {
      functions.set(node.id.name, node);
    }
  }
  return functions;
}

/** The variables that the module declares at its top level with a plain name. */
export function variablesOf(body: readonly Node[]): Map<string, Node> {
  return new Map(
    body.flatMap(node =>
      node.type === 'VariableDeclaration'
        ? node.declarations.flatMap(item =>
            item.id.type === 'Identifier' ? [[item.id.name, item] as [string, Node]] : [],
          )
        : [],
    ),
  );
}

/**
 * Follows the instance that a statement makes when the module loads, through the functions of the
 * module that the statement calls, to the variables and the global properties that keep it.
 */
export class Placement {
  /** The names that the instance is read by: a variable, or the key of a global property. */
  public readonly stores = new Set<string>();
  /** The functions that the statement runs with the instance, or that read a store. */
  public readonly runs = new Map<string, Scope>();
  public readonly into: Make['into'] = [];
  public readonly reads = new Set<string>();
  /** The nodes that write a store, which are no read of it. */
  readonly #writes = new Set<Node>();
  /** The functions that return the instance. */
  readonly #returning = new Set<string>();
  readonly #functions: ReadonlyMap<string, FunctionNode>;
  readonly #variables: ReadonlyMap<string, Node>;
  readonly #statement: Scope;

  public constructor(statement: Node, body: readonly Node[]) {
    this.#functions = functionsOf(body);
    this.#variables = variablesOf(body);
    this.#statement = new Scope(statement);
  }

  /** Whether the statement and the functions that it runs only keep the instance. */
  public follow(made: Node): boolean {
    if (!this.#kept(made, this.#statement) || this.stores.size === 0) {
      return false;
    }
    // Reading a store gives the instance again, and that can add a store or a function.
    for (let size = -1; size !== this.stores.size + this.runs.size + this.#returning.size;) {
      size = this.stores.size + this.runs.size + this.#returning.size;
      if (!this.#findReaders() || !this.#scopes().every(scope => this.#keepsReads(scope))) {
        return false;
      }
    }
    return true;
  }

  #scopes(): Scope[] {
    return [this.#statement, ...this.runs.values()];
  }

  #scopeOf(name: string, fn: FunctionNode): Scope {
    const scope = this.runs.get(name) ?? new Scope(fn);
    this.runs.set(name, scope);
    return scope;
  }

  /** Adds each function that reads a store and that the statement runs. Such a function is only called. */
  #findReaders(): boolean {
    return this.#scopes().every(scope =>
      [...this.#functions].every(([name, fn]) => {
        const mentions = scope.mentions(name).filter(node => node !== fn.id);
        if (mentions.length === 0) {
          return true;
        }
        const own = new Scope(fn);
        if (!this.runs.has(name) && ![...this.stores].some(store => own.mentions(store).length)) {
          return true;
        }
        this.#scopeOf(name, fn);
        return mentions.every(node => {
          const { parent, inner } = scope.outer(node);
          return parent?.type === 'CallExpression' && parent.callee === inner;
        });
      }),
    );
  }

  /** Whether every read of a store, and every call that returns the instance, only keeps it. */
  #keepsReads(scope: Scope): boolean {
    const reads = [...this.stores].flatMap(name =>
      scope.mentions(name).filter(node => !this.#writes.has(node)),
    );
    const calls = [...this.#returning].flatMap(name =>
      scope.mentions(name).flatMap(node => {
        const { parent, inner } = scope.outer(node);
        return parent?.type === 'CallExpression' && parent.callee === inner ? [parent] : [];
      }),
    );
    return (
      calls.every(call => this.#kept(call, scope)) &&
      reads.every(node => {
        const { parent } = scope.outer(node);
        const member =
          parent?.type === 'MemberExpression' &&
          parent.computed &&
          strip(parent.property) === node &&
          isName(strip(parent.object), 'globalThis');
        return this.#kept(member ? parent : node, scope);
      })
    );
  }

  #kept(value: Node, scope: Scope): boolean {
    return onlyKeeps(value, scope, this.#keeper(scope), this.reads);
  }

  /** Notes where the instance is kept. Only this module can read it: the value of the name before has to be `holds`. */
  #store(node: Node, holds: (init: Node | null) => boolean): boolean {
    const name = strip(node);
    const variable = name.type === 'Identifier' ? this.#variables.get(name.name) : undefined;
    if (
      name.type !== 'Identifier' ||
      variable?.type !== 'VariableDeclarator' ||
      !holds(variable.init)
    ) {
      return false;
    }
    this.stores.add(name.name);
    this.#writes.add(name);
    return true;
  }

  #keeper(scope: Scope): Keeper {
    return {
      writes: target => this.#store(target, init => init === null || init.type === 'Literal'),
      passes: (call, index) => this.#passed(call, index, scope),
      returns: (): boolean => {
        const name = [...this.runs].find(([, own]) => own === scope)?.[0];
        this.#returning.add(name ?? '');
        return name !== undefined;
      },
      defines: (call): boolean => {
        const [target, key] = call.type === 'CallExpression' ? call.arguments : [];
        return (
          call.type === 'CallExpression' &&
          call.callee.type === 'MemberExpression' &&
          !call.callee.computed &&
          isName(call.callee.object, 'Object') &&
          isName(call.callee.property, 'defineProperty') &&
          isName(target, 'globalThis') &&
          key !== undefined &&
          this.#store(key, init => init !== null && isSymbolKey(init))
        );
      },
    };
  }

  /** Follows an argument into the function of the module, or into the constructor, that gets it. */
  #passed(call: Node, index: number, scope: Scope): boolean {
    if (
      (call.type !== 'CallExpression' && call.type !== 'NewExpression') ||
      call.callee.type !== 'Identifier' ||
      call.arguments.some(argument => argument.type === 'SpreadElement')
    ) {
      return false;
    }
    const { name } = call.callee;
    if (call.type === 'NewExpression') {
      this.into.push({ name, index });
      // The new object holds the instance.
      return this.#kept(call, scope);
    }
    const fn = this.#functions.get(name);
    const param = fn?.params[index];
    if (fn === undefined || param?.type !== 'Identifier' || this.runs.has(name)) {
      return false;
    }
    const inner = this.#scopeOf(name, fn);
    return (
      inner.mentions('arguments').length === 0 &&
      inner.mentions(param.name).every(node => node === param || this.#kept(node, inner))
    );
  }
}
