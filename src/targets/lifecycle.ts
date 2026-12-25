import { findDataDirectory, readDataFile } from '@/data/data-directory.ts';
import type { TargetKey } from '@/types.ts';

import type { Target } from './target.ts';

/** An announced end or deprecation of a platform, from `data/lifecycle.json`. */
export interface Lifecycle {
  status: 'deprecated' | 'ending';
  /** The day it ends or ended, only when the source gives one. */
  date?: string;
  /** Quotes the source, and predicts nothing that it does not say. */
  sentence: string;
  source: string;
  /** `false` when the runtime still gets fixes, so a note on each check would be noise. */
  onCheck?: boolean;
}

export function readLifecycles(): Partial<Record<TargetKey, Lifecycle>> {
  return readDataFile<{ targets: Partial<Record<TargetKey, Lifecycle>> }>(
    findDataDirectory(),
    'lifecycle.json',
  ).targets;
}

export function lifecycleText({ sentence, date, source }: Lifecycle): string {
  const day = date === undefined ? '' : ` Date: ${date}.`;
  return `${sentence}${day} See ${source}`;
}

/** Puts the note first, before the notes about one result. */
export function withLifecycleNote(target: Target): Target {
  const lifecycle = readLifecycles()[target.info.key];
  if (lifecycle === undefined || lifecycle.onCheck === false) {
    return target;
  }
  const notes = [lifecycleText(lifecycle), ...target.info.notes];
  return { ...target, info: { ...target.info, notes } };
}
