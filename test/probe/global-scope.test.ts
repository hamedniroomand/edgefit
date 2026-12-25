import { buildSpec } from '@scripts/probe/apis.mjs';
import { globalScopeWorker } from '@scripts/probe/workerd/global-scope.mjs';
import { describe, expect, it } from 'vite-plus/test';

describe('the probe of calls in global scope', () => {
  it('leaves those entries out of the calls in a request', () => {
    const { apis, globalScope } = buildSpec('workerd');
    expect(globalScope).toContainEqual({ api: 'crypto.randomBytes', form: 'callWithoutCallback' });
    expect(apis.map(entry => entry.api)).not.toContain('cloudflare:sockets.connect');
  });

  it('writes a Worker that makes the call as it loads', () => {
    expect(globalScopeWorker('*globals*.fetch', 'await')).toMatch(/^await globalThis\.fetch\('/u);
    expect(globalScopeWorker('*globals*.WebSocket', 'call')).toMatch(
      /^new globalThis\.WebSocket\(/u,
    );
    expect(globalScopeWorker('cloudflare:sockets.connect', 'call')).toContain(
      "import * as module from 'cloudflare:sockets';\nmodule.connect(",
    );
  });
});
