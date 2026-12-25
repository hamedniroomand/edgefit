/**
 * The check of the `startup` entries: each call runs as a Worker loads, where it must work, and in a
 * request, where it must not. With the flag off it must fail as the Worker loads too.
 */

const bytes = 'new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])';

/** Each call gives code to run, so it gets as far as the rule. */
const CALLS = {
  '*globals*.eval': "eval('1')",
  '*globals*.Function.(string)': "Function('return 1')",
  '*globals*.WebAssembly.compile': `WebAssembly.compile(${bytes})`,
  '*globals*.WebAssembly.instantiate.(bytes)': `WebAssembly.instantiate(${bytes})`,
  '*globals*.WebAssembly.Module.(bytes)': `new WebAssembly.Module(${bytes})`,
};

export function startupWorker(api) {
  return `const attempt = async () => {
  try {
    await ${CALLS[api]};
    return 'works';
  } catch (error) {
    return error.message;
  }
};
// Not awaited: a compile finishes only after the module has loaded.
let atLoad;
attempt().then(result => (atLoad = result));
export default {
  async fetch() {
    await new Promise(resolve => setTimeout(resolve, 200));
    return Response.json({ load: atLoad, request: await attempt() });
  },
};
`;
}

const refused = /disallowed/u;

/**
 * `gated` when the answers of the Worker with the flag on and off are those of the data, else
 * what did not hold.
 */
export function startupOutcome(on, off) {
  if (on?.load !== 'works') {
    return `as the module loads: ${on?.load}`;
  }
  if (!refused.test(on.request)) {
    return `in a request: ${on.request}`;
  }
  return refused.test(off?.load) ? 'gated' : `with the flag off: ${off?.load}`;
}
