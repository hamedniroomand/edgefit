import type { LookupResult } from '@/data/dump.ts';

import { isDateGateOpen } from './gates.ts';
import { gateSuggestion } from './settings.ts';
import type { WorkerdSettings } from './settings.ts';

/** Says on a call that works only while the module loads whether it does at these settings. */
export function openStartup(result: LookupResult, settings: WorkerdSettings): LookupResult {
  const { startup } = result;
  if (startup === undefined) {
    return result;
  }
  const open = isDateGateOpen(startup.gate, settings);
  const suggestion = open ? {} : { suggestion: gateSuggestion(startup.gate, settings) };
  return { ...result, startup: { ...startup, open, ...suggestion } };
}
