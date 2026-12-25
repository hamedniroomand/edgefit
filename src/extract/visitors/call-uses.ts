import type { Node } from 'oxc-parser';

import { schemeOf } from '@/data/builtins.ts';
import { childNodes, isFunction, stringLiteral, staticKey, strip } from '@/extract/ast.ts';
import type { NodeOf } from '@/extract/ast.ts';
import type { VisitContext } from '@/extract/context.ts';
import { recordPackageFile } from '@/extract/package-files.ts';
import { isGlobal } from '@/extract/runtimes.ts';
import { isWasmImport } from '@/extract/scope.ts';

// The call of the `Function` constructor with code in a string, which Vercel's Edge runtime
// disables. Shown as `Function(string)`.
const dynamicFunction = { module: '*globals*', path: ['Function', '(string)'] };

/** `Function('return this')()` is the classic way to reach the global object, and code that uses it checks for `globalThis` first. */
const isGlobalObjectIdiom = /^\s*return\s+this\s*;?\s*$/u;

/** `(async () => {}).constructor`: the constructor of a function, which also builds code from a string. */
function isFunctionConstructor(callee: Node): boolean {
  const inner = strip(callee);
  return (
    inner.type === 'MemberExpression' &&
    staticKey(inner.property, inner.computed) === 'constructor' &&
    isFunction(strip(inner.object))
  );
}

/** `Function(code)` and `new Function(code)`: code built from a string. Without arguments it builds nothing to run. */
export function recordDynamicFunction(
  node: NodeOf<'CallExpression'> | NodeOf<'NewExpression'>,
  context: VisitContext,
): void {
  const [only] = node.arguments;
  const text = node.arguments.length === 1 && only !== undefined ? stringLiteral(only) : undefined;
  if (only === undefined || (text !== undefined && isGlobalObjectIdiom.test(text))) {
    return;
  }
  if (isGlobal(node.callee, 'Function', context)) {
    context.useRef(dynamicFunction, node.start);
  } else if (isFunctionConstructor(node.callee)) {
    context.collector.startupOnly(dynamicFunction, node.start);
  }
}

// `new WebAssembly.Module(bytes)`, which compiles the bytes at once. Shown as
// `WebAssembly.Module(bytes)`.
const wasmModule = { module: '*globals*', path: ['WebAssembly', 'Module', '(bytes)'] };

/** Whether the code tests `name instanceof WebAssembly.Module`, as before it compiles only bytes. */
function testsForModule(node: Node, name: string, context: VisitContext): boolean {
  const tests =
    node.type === 'BinaryExpression' &&
    node.operator === 'instanceof' &&
    node.left.type === 'Identifier' &&
    node.left.name === name &&
    node.right.type === 'MemberExpression' &&
    staticKey(node.right.property, node.right.computed) === 'Module' &&
    isGlobal(node.right.object, 'WebAssembly', context);
  return tests || childNodes(node).some(child => testsForModule(child, name, context));
}

/**
 * A source that is an imported module, or that the function around the call tests for one, is not
 * recorded: wasm-bindgen compiles only a source that is not a module yet.
 */
export function recordWasmModule(node: NodeOf<'NewExpression'>, context: VisitContext): void {
  const callee = strip(node.callee);
  const [source] = node.arguments;
  if (
    source === undefined ||
    callee.type !== 'MemberExpression' ||
    staticKey(callee.property, callee.computed) !== 'Module' ||
    !isGlobal(callee.object, 'WebAssembly', context)
  ) {
    return;
  }
  const inner = strip(source);
  if (inner.type === 'Identifier') {
    const around = context.ancestors().find(ancestor => isFunction(ancestor));
    if (isWasmImport(context.scope, inner.name)) {
      return;
    }
    if (around !== undefined && testsForModule(around, inner.name, context)) {
      return;
    }
  }
  context.collector.startupOnly(wasmModule, node.start);
}

// The call of `WebAssembly.instantiate` with a source other than an imported module, which Vercel's
// Edge runtime disables. Shown as `WebAssembly.instantiate(bytes)`.
const wasmBytes = { module: '*globals*', path: ['WebAssembly', 'instantiate', '(bytes)'] };

/** Only an imported module can be instantiated; a parameter may hold one, which edgefit cannot see. */
function recordWasmBytes(node: NodeOf<'CallExpression'>, context: VisitContext): void {
  const callee = strip(node.callee);
  const [source] = node.arguments;
  if (
    source === undefined ||
    callee.type !== 'MemberExpression' ||
    staticKey(callee.property, callee.computed) !== 'instantiate' ||
    !isGlobal(callee.object, 'WebAssembly', context)
  ) {
    return;
  }
  const inner = strip(source);
  if (inner.type !== 'Identifier' || !isWasmImport(context.scope, inner.name)) {
    context.useRef(wasmBytes, node.start);
  }
}

/** The uses that a call is on its own: `WebAssembly.instantiate` with bytes, and a read of a file of the package. */
export function recordCallUses(node: NodeOf<'CallExpression'>, context: VisitContext): void {
  recordWasmBytes(node, context);
  recordPackageFile(node, context);
}

/**
 * Whether the `import()` of another runtime's module, or the call on top of the stack that stands
 * for it, gets a rejection handler: `.catch()`, or `.then()` with two arguments, here or later in
 * the chain. ponytail: Node.js modules do not read a handler yet.
 */
export function handlesRejection(specifier: string, context: VisitContext): boolean {
  if (schemeOf(specifier) === undefined) {
    return false;
  }
  let value: Node | undefined = context.collector.stack.at(-1);
  const above = context.ancestors();
  for (let index = 0; index + 1 < above.length; index += 2) {
    const [member, call] = [above[index], above[index + 1]];
    if (
      member?.type !== 'MemberExpression' ||
      member.object !== value ||
      call?.type !== 'CallExpression' ||
      call.callee !== member
    ) {
      return false;
    }
    const name = staticKey(member.property, member.computed);
    if (name === 'catch' || (name === 'then' && call.arguments.length > 1)) {
      return true;
    }
    value = call;
  }
  return false;
}
