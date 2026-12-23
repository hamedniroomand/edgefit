import type { Node } from 'oxc-parser';

import { isFunction, isTypeOnly, strip } from '@/extract/ast.ts';
import type { NodeOf } from '@/extract/ast.ts';

import { ShapeBuilder, isLazyClass, rootNames } from './builder.ts';
import type { ModuleShape } from './builder.ts';
import { addClassWrites, classWrite } from './cjs-class-writes.ts';
import type { ClassWrite } from './cjs-class-writes.ts';
import { ExportWriter } from './cjs-exports.ts';
import {
  destructuredNames,
  helperName,
  isExportsObject,
  isName,
  opaqueNames,
  requireCall,
  requiredBy,
  starHelpers,
  topLevelFunctions,
} from './cjs-forms.ts';
import type { Call, Helpers, RequireUse } from './cjs-forms.ts';
import { noteOtherRequires, readableNestedBindings } from './cjs-nested.ts';
import { readRequires } from './cjs-objects.ts';
import {
  addWriteInto,
  exportWrittenInto,
  joinProperties,
  resolveOwnReads,
  resolveThisReads,
} from './cjs-own-exports.ts';
import type { WriteInto } from './cjs-own-exports.ts';
import { selfReach, setsModuleExportsTo } from './cjs-values.ts';
import type { ExportContext } from './cjs-values.ts';

class CommonJsReader {
  readonly #builder = new ShapeBuilder();
  readonly #helpers: Helpers;
  /** The `require` calls whose use is understood. */
  readonly #read = new Set<Node>();
  /** The `require` calls that are the whole value of a declarator that binds or destructures the result. */
  readonly #bound = new Set<Node>();
  readonly #context: ExportContext;
  readonly #writer: ExportWriter;
  readonly #body: readonly Node[];
  /** The statements that write into an export, filed once the exports are known. */
  readonly #writesInto: WriteInto[] = [];
  /** The statements that add to a class or a function, filed once all of them are known. */
  readonly #classWrites: ClassWrite[] = [];

  public constructor(body: readonly Node[]) {
    this.#body = body;
    this.#helpers = topLevelFunctions(body);
    this.#context = {
      builder: this.#builder,
      helpers: this.#helpers,
      load: (found: RequireUse): void => {
        this.#load(found);
      },
      reaches: selfReach(body),
    };
    this.#writer = new ExportWriter(this.#context);
  }

  public get shape(): ModuleShape {
    return this.#builder.shape;
  }

  public run(): ModuleShape {
    const { shape } = this.#builder;
    shape.commonJs = true;
    for (const statement of this.#body) {
      this.#statement(statement);
    }
    this.#readNestedRequires();
    this.#finish();
    return shape;
  }

  /** A `require` inside a function asks for its module only when the code that holds it is used. */
  #readNestedRequires(): void {
    const { shape } = this.#builder;
    const topLevel = new Map(
      [...shape.imports].map(([local, source]) => [
        local,
        `${source.specifier}\0${source.imported}`,
      ]),
    );
    for (const { found, local, imported, direct } of readableNestedBindings(
      this.#body,
      this.#helpers,
      topLevel,
    )) {
      this.#load(found);
      if (direct) {
        this.#bound.add(found.call);
      }
      shape.imports.set(local, { specifier: found.specifier, imported });
      if (imported === '*') {
        shape.bindings.add(local);
      }
    }
  }

  #finish(): void {
    const { shape } = this.#builder;
    // `settle` reads which units use the exported value, so every unit must be there.
    addClassWrites(this.#builder, this.#body, this.#classWrites);
    const settled = this.#writer.settle();
    joinProperties(shape);
    for (const write of this.#writesInto) {
      addWriteInto(this.#builder, write);
    }
    resolveThisReads(shape);
    // resolveOwnReads needs moduleExports, so it runs after settle(); a resolved read never counts
    // as a use for settle().
    resolveOwnReads(shape);
    shape.units.sort((left, right) => left.start - right.start);
    noteOtherRequires(shape, this.#body, this.#read, this.#bound);
    // Compiler helpers need no exception here. `mentionsIn` does not count an `exports` that a helper
    // declares as a parameter, as in tsc's `__exportStar(m, exports)`.
    shape.traceable =
      settled &&
      !shape.units.some(unit => [...opaqueNames].some(name => rootNames(unit).has(name)));
  }

  /** Notes a `require` that is the whole value of the declarator that binds or destructures it. */
  #markBound(required: RequireUse, init: Node | null): void {
    if (init !== null && strip(init) === required.call) {
      this.#bound.add(required.call);
    }
  }

  /** A `require` whose use is understood, which also loads the module. */
  #load(found: RequireUse): void {
    this.#read.add(found.call);
    this.#builder.importFrom(found.specifier);
  }

  #statement(node: Node): void {
    if (isTypeOnly(node)) {
      return;
    }
    if (node.type === 'ExpressionStatement') {
      const expression = strip(node.expression);
      const name = exportWrittenInto(expression);
      if (name !== undefined && expression.type === 'AssignmentExpression') {
        this.#writesInto.push({ node, name, value: expression.right });
      } else if (!this.#expression(expression)) {
        this.#plainStatement(node, expression);
      }
    } else if (node.type === 'VariableDeclaration') {
      for (const declarator of node.declarations) {
        this.#declarator(declarator);
      }
    } else if (node.type === 'FunctionDeclaration') {
      this.#builder.unit(node, node.id?.name);
    } else if (node.type === 'ClassDeclaration') {
      this.#builder.unit(node, isLazyClass(node) ? node.id?.name : undefined);
    } else {
      this.#builder.unit(node);
    }
  }

  /** A statement that sets no export: it can add to a class or a function, or it only runs. */
  #plainStatement(node: Node, expression: Node): void {
    const write = classWrite(node, expression);
    if (write === undefined) {
      this.#builder.unit(node);
    } else {
      this.#classWrites.push(write);
    }
  }

  #declarator(node: NodeOf<'VariableDeclarator'>): void {
    const { id, init } = node;
    const required = init === null ? undefined : requiredBy(init, this.#helpers);
    if (required !== undefined && id.type === 'Identifier') {
      // `const x = require('s')`: what is read from `x` is what is asked of `s`. After
      // `const x = require('s').a`, only `a` is asked, once `x` is used.
      const { specifier, member } = required;
      this.#load(required);
      this.#markBound(required, init);
      this.#builder.unit(node, id.name, new Set());
      this.#builder.shape.imports.set(id.name, { specifier, imported: member ?? '*' });
      if (member === undefined) {
        this.#builder.shape.bindings.add(id.name);
      }
      return;
    }
    if (required !== undefined && required.member === undefined && id.type === 'ObjectPattern') {
      const names = destructuredNames(id);
      if (names !== undefined) {
        this.#load(required);
        this.#markBound(required, init);
        for (const [local, imported, property] of names) {
          this.#builder.unit(property, local, new Set());
          this.#builder.shape.imports.set(local, { specifier: required.specifier, imported });
        }
        return;
      }
    }
    if (id.type === 'Identifier' && init !== null) {
      if (!this.#exportedValue(node, id.name, init)) {
        this.#namedValue(node, id.name, strip(init));
      }
    } else {
      this.#builder.unit(node);
    }
  }

  /** `const name = value`: a function, a helper and `{ a: require('s') }` wait to be used. Any other value runs when the module loads. */
  #namedValue(node: Node, name: string, value: Node): void {
    const requires =
      value.type === 'ObjectExpression' ? readRequires(this.#context, value) : undefined;
    const lazy = requires !== undefined || isFunction(value) || this.#helpers.all.has(name);
    this.#builder.unit(node, lazy ? name : undefined, requires);
  }

  /** `const name = value`, where `value` is the object that `module.exports` is set to, or is `exports.key = function …` (or `module.exports.key =`, or a lazy class). */
  #exportedValue(node: Node, name: string, init: Node): boolean {
    const value = strip(init);
    if (value.type === 'ObjectExpression' && setsModuleExportsTo(this.#body, name)) {
      this.#writer.readObject(name, value);
      return true;
    }
    return this.#writer.alias(name, init, node);
  }

  /** Reads the expression of a statement, and says whether it was understood. */
  #expression(node: Node): boolean {
    if (node.type === 'Literal') {
      return typeof node.value === 'string';
    }
    if (node.type === 'LogicalExpression' && node.operator === '&&') {
      // `0 && (module.exports = { a: null })` is a hint to tools that read the exports by name.
      const left = strip(node.left);
      return left.type === 'Literal' && left.value === 0;
    }
    if (node.type === 'AssignmentExpression') {
      return this.#writer.assignment(node);
    }
    if (node.type === 'CallExpression') {
      return this.#call(node);
    }
    return false;
  }

  #call(node: Call): boolean {
    const { callee, arguments: args } = node;
    const bare = requireCall(node);
    if (bare !== undefined) {
      // `require('s');` loads the module and asks nothing of it.
      this.#load({ ...bare, member: undefined });
      return true;
    }
    if (
      callee.type === 'MemberExpression' &&
      isName(callee.object, 'Object') &&
      isName(callee.property, 'defineProperty') &&
      args.length === 3
    ) {
      return this.#writer.defineProperty(args as [Node, Node, Node]);
    }
    if (args.length !== 2) {
      return false;
    }
    const [first, second] = args as [Node, Node];
    if (
      callee.type === 'MemberExpression' &&
      isExportsObject(callee.object) &&
      isName(callee.property, '__defineGetter__')
    ) {
      return this.#writer.defineGetter([first, second]);
    }
    const helper = helperName(callee, this.#helpers);
    if (helper !== undefined && this.#helpers.getters.has(helper) && isExportsObject(first)) {
      return this.#writer.getters(second);
    }
    if (helper !== undefined && starHelpers.has(helper)) {
      const required = requireCall(first);
      if (required !== undefined && isExportsObject(second)) {
        this.#load({ ...required, member: undefined });
        this.#builder.shape.stars.push(required.specifier);
        return true;
      }
    }
    return false;
  }
}

/** Splits the top level of a CommonJS module into the pieces that run on load and the pieces that wait to be used. */
export function collectCommonJsShape(body: readonly Node[]): ModuleShape {
  return new CommonJsReader(body).run();
}
