import type { Node } from 'oxc-parser';

import { builtinName } from '@/data/builtins.ts';
import { staticKey } from '@/extract/ast.ts';
import type { NodeOf } from '@/extract/ast.ts';
import { fileMembers } from '@/extract/bindings.ts';
import type { VisitContext, Visitor } from '@/extract/context.ts';
import { exportedCheck } from '@/extract/exported-checks.ts';
import { displayRef, isGlobalRoot, moduleRef } from '@/extract/refs.ts';
import { assign, isTracked, lookup, lookupString } from '@/extract/scope.ts';
import type { Binding } from '@/extract/scope.ts';
import type { ApiRef } from '@/types.ts';

// What Vercel's Edge runtime accepts as a WebAssembly module: a `.wasm` file, with or without `?module`.
const wasmSource = /\.wasm(?:\?module)?$/u;

function namedRef(module: string, name: Node): ApiRef {
  const key = staticKey(name, false) ?? 'default';
  return key === 'default' ? moduleRef(module) : { module, path: [key] };
}

/** What another file of the graph exports under an imported name: a plain string or a check. */
function seedImported(
  specifier: NodeOf<'ImportDeclaration'>['specifiers'][number],
  context: VisitContext,
): void {
  const name = specifier.local.name;
  const text = context.collector.importedStrings.get(name);
  if (text !== undefined) {
    context.scope.strings.set(name, text);
  }
  const held = context.collector.importedChecks.get(name);
  if (
    held !== undefined &&
    specifier.type === 'ImportSpecifier' &&
    staticKey(specifier.imported, false) !== 'default'
  ) {
    const check = { test: specifier, negated: false, call: false, busy: false, region: undefined };
    context.scope.checks.set(name, { ...check, scope: context.scope, held });
  }
}

export const visitImport: Visitor<NodeOf<'ImportDeclaration'>> = (node, context) => {
  const used = node.specifiers.filter(
    specifier => !context.typeOnlyImports.has(specifier.local.name),
  );
  if (node.importKind === 'type' || (node.specifiers.length > 0 && used.length === 0)) {
    return;
  }
  // `import { type A } from 'x'` imports nothing when the compiler removes the line.
  const onlyTypes =
    used.length > 0 &&
    used.every(item => item.type === 'ImportSpecifier' && item.importKind === 'type');
  if (!onlyTypes) {
    context.collector.load(node.source.value, node.source.start);
  }
  const module = builtinName(node.source.value);
  if (module === undefined) {
    const isWasm = wasmSource.test(node.source.value);
    for (const specifier of used) {
      seedImported(specifier, context);
      const alias = context.collector.importedModules.get(specifier.local.name);
      const members =
        specifier.type === 'ImportNamespaceSpecifier'
          ? fileMembers(context.collector.importedModules, node.source.value)
          : undefined;
      let binding: Binding = alias === undefined ? null : { ref: alias, recorded: false };
      if (members !== undefined) {
        binding = { ref: moduleRef('*file*'), recorded: false, members };
      }
      assign(context.scope, specifier.local.name, binding);
      if (isWasm && specifier.type !== 'ImportSpecifier') {
        context.scope.wasmImports.add(specifier.local.name);
      }
    }
    return;
  }
  context.collector.api(moduleRef(module), node.source.start);
  for (const specifier of used) {
    if (specifier.type !== 'ImportSpecifier') {
      assign(context.scope, specifier.local.name, { ref: moduleRef(module), recorded: false });
    } else if (specifier.importKind !== 'type') {
      const ref = namedRef(module, specifier.imported);
      // Named imports are read where they are used when the platform stubs out the module.
      const recorded = ref.path.length > 0 && !context.collector.lazyNodeImports;
      if (recorded) {
        context.collector.api(ref, specifier.imported.start);
      }
      assign(context.scope, specifier.local.name, { ref, recorded });
    }
  }
};

export function exportLocal(local: Node, exported: string, context: VisitContext): void {
  const binding = local.type === 'Identifier' ? lookup(context.scope, local.name) : undefined;
  // The global object says nothing about which API is used, wherever it goes.
  if (isTracked(binding) && !isGlobalRoot(binding.ref)) {
    context.collector.aliases.set(exported, { ref: binding.ref, offset: local.start });
    context.collector.dynamic(
      binding.ref,
      displayRef(binding.ref),
      'exported, so its members may be used elsewhere',
      local.start,
      true,
    );
  }
}

/** `export const name = 'text'` makes the string available to the files that import the name. */
function exportStrings(declaration: Node, context: VisitContext): void {
  if (declaration.type !== 'VariableDeclaration' || declaration.kind !== 'const') {
    return;
  }
  for (const { id } of declaration.declarations) {
    const text = id.type === 'Identifier' ? lookupString(context.scope, id.name) : undefined;
    if (id.type === 'Identifier' && text !== undefined) {
      context.collector.strings.set(id.name, text);
    }
  }
}

/**
 * `export const name = check` and `export { name }` of such a `const` tell the files that import
 * the name what the check tells. A `let` or `var` can change, and a default export is not followed.
 * An export inside a TypeScript `namespace` is a member of the namespace, not of the module.
 */
function exportCheck(local: string, exported: string, context: VisitContext): void {
  const followed = exported !== 'default' && context.parent()?.type === 'Program';
  const held = followed ? exportedCheck(local, context) : undefined;
  if (held !== undefined) {
    context.collector.checks.set(exported, held);
  }
}

/** Records the load that `export … from` makes, which a compiler removes when it names only types. */
function loadExportSource(
  { source, specifiers }: NodeOf<'ExportNamedDeclaration'>,
  context: VisitContext,
): void {
  const onlyTypes = specifiers.length > 0 && specifiers.every(item => item.exportKind === 'type');
  if (source !== null && !onlyTypes) {
    context.collector.load(source.value, source.start);
  }
}

export const visitExportNamed: Visitor<NodeOf<'ExportNamedDeclaration'>> = (node, context) => {
  if (node.exportKind === 'type') {
    return;
  }
  if (node.declaration !== null) {
    context.visit(node.declaration);
    exportStrings(node.declaration, context);
    if (node.declaration.type === 'VariableDeclaration') {
      for (const { id } of node.declaration.declarations) {
        if (id.type === 'Identifier') {
          exportCheck(id.name, id.name, context);
        }
      }
    }
    return;
  }
  const module = node.source === null ? undefined : builtinName(node.source.value);
  loadExportSource(node, context);
  if (node.source !== null && module === undefined) {
    return;
  }
  for (const specifier of node.specifiers) {
    if (specifier.exportKind === 'type') {
      continue;
    }
    if (module === undefined) {
      const exported = staticKey(specifier.exported, false) ?? 'default';
      const text =
        specifier.local.type === 'Identifier' && node.source === null
          ? lookupString(context.scope, specifier.local.name)
          : undefined;
      if (text !== undefined) {
        context.collector.strings.set(exported, text);
      }
      if (specifier.local.type === 'Identifier' && node.source === null) {
        exportCheck(specifier.local.name, exported, context);
      }
      exportLocal(specifier.local, exported, context);
    } else {
      const ref = namedRef(module, specifier.local);
      const exported = staticKey(specifier.exported, false) ?? 'default';
      context.collector.aliases.set(exported, { ref, offset: specifier.local.start });
      context.collector.api(ref, specifier.local.start);
      context.collector.dynamic(ref, displayRef(ref), 're-exported', specifier.local.start, true);
    }
  }
};

/** `export default name` of a module is an export of that module. */
/** The name that `exports.name = …` or `module.exports.name = …` sets, if `node` is that member. */
export function commonJsExportName(node: Node): string | undefined {
  if (node.type !== 'MemberExpression') {
    return undefined;
  }
  const { object } = node;
  const isExports = object.type === 'Identifier' && object.name === 'exports';
  const isModuleExports =
    object.type === 'MemberExpression' &&
    object.object.type === 'Identifier' &&
    object.object.name === 'module' &&
    staticKey(object.property, object.computed) === 'exports';
  return isExports || isModuleExports ? staticKey(node.property, node.computed) : undefined;
}

/** Whether `node` is `module.exports` itself, which `module.exports = value` replaces. */
export function isWholeExports(node: Node): boolean {
  return (
    node.type === 'MemberExpression' &&
    node.object.type === 'Identifier' &&
    node.object.name === 'module' &&
    staticKey(node.property, node.computed) === 'exports'
  );
}

export const visitExportDefault: Visitor<NodeOf<'ExportDefaultDeclaration'>> = (node, context) => {
  if (node.declaration.type === 'Identifier') {
    const binding = lookup(context.scope, node.declaration.name);
    if (isTracked(binding) && binding.ref.module !== '*globals*') {
      exportLocal(node.declaration, 'default', context);
      return;
    }
  }
  context.visitChildren(node);
};

export const visitExportAll: Visitor<NodeOf<'ExportAllDeclaration'>> = (node, context) => {
  if (node.exportKind !== 'type') {
    context.collector.load(node.source.value, node.source.start);
  }
  const module = builtinName(node.source.value);
  if (module === undefined) {
    return;
  }
  const ref = moduleRef(module);
  const exported = node.exported === null ? undefined : staticKey(node.exported, false);
  if (exported !== undefined) {
    context.collector.aliases.set(exported, { ref, offset: node.start });
  }
  context.collector.api(ref, node.source.start);
  context.collector.dynamic(
    ref,
    displayRef(ref),
    're-exported with export *',
    node.start,
    exported !== undefined,
  );
};

/** TypeScript's `import fs = require('fs')`. */
export const visitImportEquals: Visitor<NodeOf<'TSImportEqualsDeclaration'>> = (node, context) => {
  if (node.moduleReference.type !== 'TSExternalModuleReference') {
    return;
  }
  const { expression } = node.moduleReference;
  if (node.importKind !== 'type') {
    context.collector.load(expression.value, expression.start);
  }
  const module = builtinName(expression.value);
  if (module !== undefined) {
    assign(context.scope, node.id.name, { ref: moduleRef(module), recorded: false });
    context.collector.api(moduleRef(module), expression.start);
  }
};
