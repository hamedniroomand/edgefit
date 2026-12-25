/** What the guards around a usage say about when it runs, as the fields of the usage. */
import type { ApiRef, CheckCondition, GlobalCondition, RuntimeCondition, Usage } from '@/types.ts';

import type { GuardStack } from './guard-stack.ts';

export { GuardStack } from './guard-stack.ts';
export type { Guard, HeldGuards } from './guard-stack.ts';

function unique<TItem>(items: readonly TItem[]): TItem[] {
  return [...new Map(items.map(item => [JSON.stringify(item), item])).values()];
}

type Conditions = Pick<
  Usage,
  'polyfills' | 'runtimes' | 'globals' | 'failedChecks' | 'options' | 'afterCalls'
>;

/** The fields that have something to say. A field with an empty list is left out. */
function filled(lists: {
  polyfills: ApiRef[];
  runtimes: RuntimeCondition[];
  globals: GlobalCondition[];
  failedChecks: CheckCondition[][];
  options: string[];
  afterCalls: ApiRef[];
}): Conditions {
  return Object.fromEntries(Object.entries(lists).filter(([, list]) => list.length > 0));
}

export function conditionsOf(guards: GuardStack): Conditions {
  return filled({
    polyfills: guards.polyfills(),
    runtimes: guards.runtimes(),
    globals: guards.globals(),
    failedChecks: guards.failedChecks(),
    options: guards.options(),
    afterCalls: guards.afterCalls(),
  });
}

/** Adds the guards that hold around `usage` to the ones it was recorded with. */
export function addGuards(usage: Usage, guards: GuardStack): void {
  if (usage.kind === 'api' && usage.api !== undefined && guards.covers(usage.api)) {
    usage.guarded = true;
  }
  const lists = {
    runtimes: unique([...(usage.runtimes ?? []), ...guards.runtimes()]),
    globals: unique([...(usage.globals ?? []), ...guards.globals()]),
    failedChecks: unique([...(usage.failedChecks ?? []), ...guards.failedChecks()]),
    options: unique([...(usage.options ?? []), ...guards.options()]),
    // The stores around the function and those in it all hold the usage.
    polyfills: unique([...(usage.polyfills ?? []), ...guards.polyfills()]),
    afterCalls: usage.afterCalls ?? [],
  };
  Object.assign(usage, filled(lists));
}
