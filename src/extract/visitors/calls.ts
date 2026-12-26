import { builtinName } from '@/data/builtins.ts';
import type { NodeOf } from '@/extract/ast.ts';
import { interopArgument, isRequire, moduleSpecifier, resolveBinding } from '@/extract/bindings.ts';
import type { VisitContext, Visitor } from '@/extract/context.ts';
import { moduleRef } from '@/extract/refs.ts';
import { isTracked } from '@/extract/scope.ts';
import { recordBranches } from '@/extract/specifier-branches.ts';

import {
  handlesRejection,
  recordCallUses,
  recordDynamicFunction,
  recordWasmModule,
} from './call-uses.ts';
import { visitOptionalCallee } from './guards.ts';
import { visitInherits } from './inheritance.ts';

// A `require` whose module is chosen at runtime. No bundler can resolve it, and Vercel's Edge
// runtime does not allow a `require` call that is left for runtime. Shown as `require(<expression>)`.
const dynamicRequire = { module: '*globals*', path: ['require', '(dynamic)'] };

const computedModuleReason = 'the module name is computed at runtime';

// The code of the error that a load of a missing module throws, when the name has no `node:` prefix.
const missingFileCodes = { import: 'ERR_MODULE_NOT_FOUND', require: 'MODULE_NOT_FOUND' } as const;

/**
 * Runs `record` as caught where a `catch` stops the error of a missing `specifier`. The code
 * after the load then runs only when the module is there.
 */
function recordMissing(
  specifier: string,
  kind: keyof typeof missingFileCodes,
  context: VisitContext,
  record: () => void,
): void {
  const code = specifier.startsWith('node:')
    ? 'ERR_UNKNOWN_BUILTIN_MODULE'
    : missingFileCodes[kind];
  const { guards } = context.collector;
  // The error of a load from a URL has no such code, so a `catch` that checks for one rethrows it.
  if (context.collector.urls.has(specifier) || !guards.missingCode(code)) {
    record();
    return;
  }
  guards.caught(record);
  const module = builtinName(specifier);
  if (module !== undefined) {
    guards.loaded(moduleRef(module).module);
  }
}

/** Records the load of `specifier` that a `require` call makes. */
function recordRequire(specifier: string, offset: number, context: VisitContext): void {
  recordMissing(specifier, 'require', context, () => {
    context.collector.load(specifier, offset);
    const module = builtinName(specifier);
    if (module !== undefined) {
      context.useRef(moduleRef(module), offset);
    }
  });
}

function visitRequire(node: NodeOf<'CallExpression'>, context: VisitContext): void {
  const [argument] = node.arguments;
  if (argument === undefined) {
    return;
  }
  const specifier = moduleSpecifier(argument, context.scope);
  if (specifier !== undefined) {
    recordRequire(specifier, argument.start, context);
    return;
  }
  const caught = context.collector.guards.isCaught();
  // Only a caught call is read branch by branch. An uncaught `require` that is left for runtime
  // is an error on Vercel's Edge runtime, and it keeps that result.
  const read =
    caught &&
    recordBranches(argument, context, name => {
      recordRequire(name, argument.start, context);
    });
  if (!read) {
    // A `try` catches the error of a `require` that fails, so a caught one is only unknown.
    context.collector.dynamic(
      caught ? undefined : dynamicRequire,
      'require(<expression>)',
      computedModuleReason,
      node.start,
      false,
      context.supplied.has(node),
    );
  }
  context.visit(argument);
}

/** Records the load of a module by a function that only returns a `require()` of it. */
function recordRequired(
  loaded: { specifier: string; caught: boolean },
  offset: number,
  context: VisitContext,
): void {
  const module = builtinName(loaded.specifier);
  const record = (): void => {
    context.collector.load(loaded.specifier, offset);
    if (module !== undefined) {
      context.useRef(moduleRef(module), offset);
    }
  };
  // The function has a `try` that stops the error of a module that is missing.
  if (loaded.caught) {
    context.collector.guards.caught(record);
  } else {
    record();
  }
}

/**
 * A call of a function that only returns a `require()` loads that module, and so does a call of
 * one of the functions of an object of such functions. The `require()` inside them records nothing.
 */
function visitWrappedRequire(node: NodeOf<'CallExpression'>, context: VisitContext): boolean {
  if (context.wrappers.requires.has(node)) {
    return true;
  }
  const loaded = context.wrappers.requireCalls.get(node);
  const several = context.wrappers.loaderCalls.get(node) ?? (loaded === undefined ? [] : [loaded]);
  for (const load of several) {
    recordRequired(load, node.start, context);
  }
  return loaded !== undefined || context.wrappers.loaderCalls.has(node);
}

export const visitCall: Visitor<NodeOf<'CallExpression'>> = (node, context) => {
  recordDynamicFunction(node, context);
  if (visitWrappedRequire(node, context)) {
    return;
  }
  recordCallUses(node, context);
  if (isRequire(node.callee, context.scope)) {
    visitRequire(node, context);
    return;
  }
  const wrapped = context.wrappers.calls.get(node);
  if (wrapped !== undefined) {
    recordImport(wrapped, node.arguments[0]?.start ?? node.start, context);
    return;
  }
  const argument = interopArgument(node);
  const binding = argument === undefined ? undefined : resolveBinding(argument, context);
  if (argument !== undefined && isTracked(binding)) {
    context.visitBound(argument);
    // The helper call stands for the module itself; its argument was recorded above.
    context.useRef(binding.ref, node.start, false);
    return;
  }
  if (!visitInherits(node, context) && !visitOptionalCallee(node, context)) {
    context.visitChildren(node);
  }
};

/** Records the load of `specifier`, as `import()` of it does. */
function recordImport(specifier: string, offset: number, context: VisitContext): void {
  const module = builtinName(specifier);
  const handled = handlesRejection(specifier, context);
  // Only an awaited import can be caught by a `try`; a promise nothing awaits fails on its own.
  const record = (): void => {
    if (handled) {
      context.collector.guards.caught(() => {
        context.collector.load(specifier, offset, true);
      });
    } else {
      context.collector.load(specifier, offset, true);
    }
    if (module !== undefined) {
      context.useRef(moduleRef(module), offset);
    }
  };
  const run = (): void => {
    recordMissing(specifier, 'import', context, record);
  };
  if (context.parent()?.type === 'AwaitExpression') {
    run();
  } else {
    context.collector.guards.deferred(run);
  }
}

export const visitImportExpression: Visitor<NodeOf<'ImportExpression'>> = (node, context) => {
  if (context.wrappers.imports.has(node)) {
    return;
  }
  const specifier = moduleSpecifier(node.source, context.scope);
  if (specifier !== undefined) {
    recordImport(specifier, node.source.start, context);
    return;
  }
  // As for `require`, only an awaited call that a `catch` stops is read branch by branch.
  const read =
    context.collector.guards.isCaught() &&
    context.parent()?.type === 'AwaitExpression' &&
    recordBranches(node.source, context, name => {
      recordImport(name, node.source.start, context);
    });
  if (!read) {
    context.collector.dynamic(
      undefined,
      'import(<expression>)',
      computedModuleReason,
      node.start,
      false,
      context.supplied.has(node),
    );
  }
  context.visitChildren(node);
};

export const visitNew: Visitor<NodeOf<'NewExpression'>> = (node, context) => {
  recordDynamicFunction(node, context);
  recordWasmModule(node, context);
  context.visitChildren(node);
};
