import { isFunction, strip } from '@/extract/ast.ts';

import { isLazyClass, mentionsIn } from './builder.ts';
import { exportKey, requiredBy } from './cjs-forms.ts';
import type { ObjectLiteral, RequireUse } from './cjs-forms.ts';
import type { ExportContext } from './cjs-values.ts';

/**
 * What `{ a: require('s'), b: require('t').member }` mentions, when each value is a `require`, a
 * function or a literal. Such an object loads the modules, and asks them for something only once
 * the object is used. `undefined` for any other object.
 */
export function readRequires(
  { builder, helpers, load }: ExportContext,
  object: ObjectLiteral,
): Set<string> | undefined {
  const mentions = new Set<string>();
  const found: RequireUse[] = [];
  for (const property of object.properties) {
    if (property.type !== 'Property' || property.computed) {
      return undefined;
    }
    const value = strip(property.value);
    const required = requiredBy(value, helpers);
    if (required !== undefined) {
      found.push(required);
    } else if (isFunction(value)) {
      mentionsIn(value, mentions);
    } else if (value.type !== 'Literal') {
      return undefined;
    }
  }
  for (const required of found) {
    load(required);
    const local = `required:${required.call.start}`;
    const { specifier, member } = required;
    builder.shape.imports.set(local, { specifier, imported: member ?? '*' });
    mentions.add(local);
  }
  return found.length === 0 ? undefined : mentions;
}

/** Only a function or a lazy class in the object waits for the export to be used. The rest runs when the module loads. */
export function objectExport(context: ExportContext, name: string, object: ObjectLiteral): void {
  const { builder } = context;
  builder.export(name, { local: exportKey(name) });
  const requires = readRequires(context, object);
  if (requires !== undefined) {
    builder.unit(object, exportKey(name), requires);
    return;
  }
  for (const property of object.properties) {
    const value =
      property.type === 'Property' && !property.computed ? strip(property.value) : undefined;
    if (
      value !== undefined &&
      (isFunction(value) || (value.type === 'ClassExpression' && isLazyClass(value)))
    ) {
      builder.unit(property, exportKey(name), mentionsIn(value));
    } else {
      builder.unit(property);
    }
  }
}
