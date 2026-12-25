/**
 * Some runtimes do not let a module do some things while it loads, in its global scope: workerd
 * throws for random values, timers and awaited I/O, so the Worker does not start.
 */
import type { Node, Program } from 'oxc-parser';

import { isSyntheticLeaf } from '@/data/builtins.ts';
import type { GlobalScopeForm } from '@/data/dump.ts';
import type { ApiRef, StartupCall } from '@/types.ts';

import { childNodes, staticString, strip, unwrap } from './ast.ts';
import { defers, insideFunction, runsAtLoad, runsWhileLoading } from './load-time.ts';
import { passesOn } from './refs.ts';

export { runsAtLoad } from './load-time.ts';

/** What the data says about calls in global scope. Only a target with such data has it. */
export interface GlobalScopeData {
  formOf: (api: ApiRef) => GlobalScopeForm | undefined;
  /** Whether a call of the API works only while the module loads. */
  startupOnly: (api: ApiRef) => boolean;
  /** The globals that are tracked only for their calls. A read of one is no use. */
  globals: ReadonlySet<string>;
}

/** A call, or a `new`, of the API that a usage is about. */
export interface Call {
  args: readonly Node[];
  awaited: boolean;
}

/** The ancestors after the wrappers that give `node` on unchanged, such as `(0, node)`. */
function unwrapped(node: Node, outer: readonly Node[]): { node: Node; outer: readonly Node[] } {
  const [parent, ...rest] = outer;
  return parent !== undefined && passesOn(parent, node) ? unwrapped(parent, rest) : { node, outer };
}

/**
 * Whether the promise that `node` gives is awaited, so that its rejection is thrown. A `catch`, or
 * a second argument of `then`, takes the rejection instead.
 */
function isAwaited(node: Node, outer: readonly Node[]): boolean {
  const [parent, grand, ...rest] = outer;
  // `await` also passes its value on, so it is checked first.
  if (parent?.type === 'AwaitExpression') {
    return true;
  }
  if (parent === undefined) {
    return false;
  }
  if (passesOn(parent, node)) {
    return isAwaited(parent, outer.slice(1));
  }
  if (parent.type !== 'MemberExpression' || parent.object !== node || parent.computed) {
    return false;
  }
  const name = parent.property.type === 'Identifier' ? parent.property.name : undefined;
  const chained =
    grand?.type === 'CallExpression' &&
    grand.callee === parent &&
    (name === 'finally' || (name === 'then' && grand.arguments.length === 1));
  return chained && isAwaited(grand, rest);
}

/** The call of `node`, if it is called. `outer` holds the ancestors above `node`, nearest first. */
export function callOf(node: Node, outer: readonly Node[]): Call | undefined {
  const inner = unwrapped(node, outer);
  const [call, ...above] = inner.outer;
  const calls =
    (call?.type === 'CallExpression' || call?.type === 'NewExpression') &&
    call.callee === inner.node;
  return calls ? { args: call.arguments, awaited: isAwaited(call, above) } : undefined;
}

const plainValues = new Set([
  'Literal',
  'TemplateLiteral',
  'BinaryExpression',
  'UnaryExpression',
  'ObjectExpression',
  'ArrayExpression',
]);

/** Whether `argument` may be a function. A name or a member may hold one. */
function mayBeCallback(argument: Node): boolean {
  const value = strip(argument);
  if (value.type === 'Identifier') {
    return value.name !== 'undefined';
  }
  if (value.type === 'MemberExpression') {
    return (
      value.computed || value.property.type !== 'Identifier' || value.property.name !== 'length'
    );
  }
  return !plainValues.has(value.type);
}

/** Whether this call of an API of this form fails in global scope. */
function failsAs(form: GlobalScopeForm, { args, awaited }: Call): boolean {
  switch (form) {
    case 'call': {
      return true;
    }
    case 'await': {
      return awaited;
    }
    // With a callback the work waits, and the error goes to the callback.
    case 'callWithoutCallback': {
      return !args.slice(1).some(argument => mayBeCallback(argument));
    }
    // Clearing no timer does nothing, and a name may hold `undefined`.
    case 'callWithId': {
      const [id] = args;
      const value = id === undefined ? undefined : strip(id);
      return value?.type === 'Literal' && typeof value.value === 'number' && value.value > 0;
    }
    default: {
      return false;
    }
  }
}

/**
 * The API of the data that `api` is about. A read of a member of what a call gives, such as
 * `.then` of `WebAssembly.instantiate(bytes)`, is about the call.
 */
export function startupApi(data: GlobalScopeData | undefined, api: ApiRef): ApiRef {
  const end = api.path.findIndex(segment => segment.startsWith('(')) + 1;
  const call = end === 0 ? api : { ...api, path: api.path.slice(0, end) };
  return data?.startupOnly(call) === true ? call : api;
}

/** Whether the call gives code to run: `eval()` and `eval(undefined)` give none. */
function givesCode({ args: [first] }: Call): boolean {
  return first !== undefined && !(first.type === 'Identifier' && first.name === 'undefined');
}

/**
 * When a call of an API that works only while the module loads runs, or `undefined` when this is
 * no such call. An `await` at the top level is apart, because work that needs the event loop does
 * not finish while the module loads.
 */
export function startupCallOf(
  data: GlobalScopeData | undefined,
  api: ApiRef,
  call: Call | undefined,
  { stack, written }: Place,
): StartupCall | undefined {
  // A leaf such as `(string)` is recorded on the call, which is then at the top of the stack.
  const leaf = isSyntheticLeaf(api.path);
  const top = stack.at(-1);
  if (data?.startupOnly(api) !== true || written.has(api.path[0] ?? '') || top === undefined) {
    return undefined;
  }
  if (!leaf && (call === undefined || !givesCode(call))) {
    return undefined;
  }
  if (!runsWhileLoading(stack)) {
    return 'function';
  }
  const awaited = leaf ? isAwaited(top, stack.slice(0, -1).reverse()) : call?.awaited === true;
  return awaited && !insideFunction(stack) ? 'await' : 'load';
}

/** The marks of a usage for both rules, or `undefined` when there is nothing to record. */
export function callMarks(
  data: GlobalScopeData | undefined,
  api: ApiRef,
  call: Call | undefined,
  place: Place,
): { globalScope?: true; onlyGlobalScope?: true; startupCall?: StartupCall } | undefined {
  const startupCall = startupCallOf(data, api, call, place);
  const marks = globalScopeMarks(data, api, call, place);
  return startupCall === undefined ? marks : { ...marks, startupCall };
}

/** Whether only a call says something about this API. */
export function isOnlyCalls(data: GlobalScopeData | undefined, api: ApiRef): boolean {
  // A module of the runtime, such as `cloudflare:sockets`, has no data about its members.
  return api.module === '*globals*'
    ? data?.globals.has(api.path[0] ?? '') === true
    : api.module.includes(':');
}

/** What the collector knows about the place of a call. */
interface Place {
  stack: readonly Node[];
  written: ReadonlySet<string>;
  defaults?: number;
}

/**
 * The marks of the usage of `api`, which `call` calls when it is a call. `undefined` means that
 * there is nothing to record: only a call in global scope says something, and this is not one.
 */
export function globalScopeMarks(
  data: GlobalScopeData | undefined,
  api: ApiRef,
  call: Call | undefined,
  { stack, written, defaults }: Place,
): { globalScope?: true; onlyGlobalScope?: true } | undefined {
  const form = call === undefined ? undefined : data?.formOf(api);
  // A file that sets the global itself may have replaced it before this call.
  const replaced = api.module === '*globals*' && written.has(api.path[0] ?? '');
  const fails =
    form !== undefined &&
    call !== undefined &&
    failsAs(form, call) &&
    !replaced &&
    defaults === 0 &&
    runsAtLoad(stack);
  const only = isOnlyCalls(data, api);
  if (!fails) {
    return only ? undefined : {};
  }
  return only ? { globalScope: true, onlyGlobalScope: true } : { globalScope: true };
}

/** The module that one node loads, when it is a `require()` or `import()` of a plain string. */
function loadedBy(node: Node): string | undefined {
  if (node.type === 'ImportExpression') {
    return staticString(node.source);
  }
  if (node.type === 'TSImportEqualsDeclaration') {
    return node.moduleReference.type === 'TSExternalModuleReference'
      ? node.moduleReference.expression.value
      : undefined;
  }
  if (node.type !== 'CallExpression') {
    return undefined;
  }
  const callee = unwrap(node.callee) ?? node.callee;
  return callee.type === 'Identifier' && ['require', '__require'].includes(callee.name)
    ? staticString(node.arguments[0])
    : undefined;
}

/**
 * The specifiers that a file loads with `require()` or `import()`: in `global` scope those that
 * surely load with the module, and in `loading` those that may, such as one in a branch.
 */
export function moduleLoads(program: Program): { global: Set<string>; loading: Set<string> } {
  const loads = { global: new Set<string>(), loading: new Set<string>() };
  const stack: Node[] = [];
  const walk = (node: Node, deferred: boolean): void => {
    stack.push(node);
    const specifier = loadedBy(node);
    if (specifier !== undefined && runsWhileLoading(stack)) {
      loads.loading.add(specifier);
      if (!deferred) {
        loads.global.add(specifier);
      }
    }
    for (const child of childNodes(node)) {
      walk(child, deferred || defers(node, child));
    }
    stack.pop();
  };
  walk(program, false);
  return loads;
}
