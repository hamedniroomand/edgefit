import { buildSpec } from '@scripts/probe/apis.mjs';
import { startupOutcome, startupWorker } from '@scripts/probe/workerd/startup.mjs';
import { describe, expect, it } from 'vite-plus/test';

const refused = 'Code generation from strings disallowed for this context';

describe('the probe of calls that work only while a module loads', () => {
  it('has a call for each entry, and leaves them out of the calls in a request', () => {
    const { apis, startup } = buildSpec('workerd');
    expect(startup.length).toBeGreaterThan(0);
    for (const { api } of startup) {
      expect(startupWorker(api)).not.toContain('await undefined');
    }
    expect(apis.map(entry => entry.api)).not.toContain('*globals*.eval');
  });

  it('accepts only the answers of the data', () => {
    const on = { load: 'works', request: refused };
    expect(startupOutcome(on, { load: refused, request: refused })).toBe('gated');
    expect(startupOutcome(on, on)).toBe('with the flag off: works');
    expect(startupOutcome({ load: 'works', request: 'works' }, on)).toBe('in a request: works');
    expect(startupOutcome(undefined, on)).toBe('as the module loads: undefined');
  });
});
