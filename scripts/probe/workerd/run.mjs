// `node workerd/run.mjs spec.json results.json`: runs the probe in the installed `workerd` package.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { workerdSettings } from '../data.mjs';
import { compatibilityDateFor } from '../drift.mjs';
import { globalScopeError, globalScopeWorker } from './global-scope.mjs';
import { startupOutcome, startupWorker } from './startup.mjs';

const [specFile, resultsFile] = process.argv.slice(2);
const { globalScope = [], startup = [] } = JSON.parse(readFileSync(specFile, 'utf8'));
const parent = path.join(import.meta.dirname, '..');
const directory = mkdtempSync(path.join(tmpdir(), 'edgefit-workerd-'));
const port = 8787;
/** The port of the last Worker that was served on its own. */
let lastPort = port;
const installed = createRequire(path.join(process.cwd(), 'noop.js'));
const { version } = installed('workerd/package.json');
const pinned = workerdSettings();
// The latest channel uses the newest date its release accepts, because newer dates turn features on.
const compatibilityDate =
  process.env.PROBE_LATEST === '1'
    ? (compatibilityDateFor(version) ?? pinned.compatibilityDate)
    : pinned.compatibilityDate;
const { compatibilityFlags } = pinned;

const modules = [
  ['worker.mjs', path.join(import.meta.dirname, 'worker.mjs')],
  ['probe.mjs', path.join(parent, 'probe.mjs')],
  ['classify.mjs', path.join(parent, 'classify.mjs')],
];
for (const [name, source] of modules) {
  copyFileSync(source, path.join(directory, name));
}
copyFileSync(specFile, path.join(directory, 'spec.json'));
writeFileSync(
  path.join(directory, 'config.capnp'),
  `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [(name = "main", worker = .worker)],
  sockets = [(name = "http", address = "127.0.0.1:${port}", http = (), service = "main")],
);
const worker :Workerd.Worker = (
  modules = [
${modules.map(([name]) => `    (name = "${name}", esModule = embed "${name}"),`).join('\n')}
    (name = "spec.json", json = embed "spec.json"),
  ],
  compatibilityDate = "${compatibilityDate}",
  compatibilityFlags = ${JSON.stringify(compatibilityFlags)},
);
`,
);

const binary = installed.resolve('workerd/bin/workerd');

const listening = async address => {
  const response = await fetch(address).catch(() => undefined);
  return response?.text();
};

/**
 * Serves a Worker of one module in a workerd of its own, and gives what it answers to a request,
 * or `undefined` when it does not start, with what workerd said.
 */
async function serveOwn(source, name, flags = compatibilityFlags) {
  const own = path.join(directory, name);
  mkdirSync(own);
  writeFileSync(path.join(own, 'worker.mjs'), source);
  const address = `127.0.0.1:${++lastPort}`;
  writeFileSync(
    path.join(own, 'config.capnp'),
    `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [(name = "main", worker = (
    modules = [(name = "worker.mjs", esModule = embed "worker.mjs")],
    compatibilityDate = "${compatibilityDate}",
    compatibilityFlags = ${JSON.stringify(flags)},
  ))],
  sockets = [(name = "http", address = "${address}", http = (), service = "main")],
);
`,
  );
  const server = spawn(binary, ['serve', path.join(own, 'config.capnp')], {
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let errors = '';
  server.stderr.on('data', chunk => (errors += chunk));
  let ended = false;
  const closed = once(server, 'close').then(() => (ended = true));
  let answer;
  for (let attempt = 0; answer === undefined && !ended && attempt < 50; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 200));
    answer = await listening(`http://${address}`);
  }
  server.kill();
  await closed;
  return { answer, errors };
}

/**
 * Starts a Worker that calls the API as it loads. `stops` when workerd refuses the call, `starts`
 * when the Worker answers, else the first line of what workerd said.
 */
async function startInGlobalScope({ api, form }, index) {
  const { answer, errors } = await serveOwn(globalScopeWorker(api, form), `global-${index}`);
  if (errors.includes(globalScopeError)) {
    return 'stops';
  }
  return answer === undefined ? (errors.trim().split('\n')[0] ?? 'no answer') : 'starts';
}

/** What the call does with the flag of the data on and off, see `startupOutcome`. */
async function startupOf({ api }, index) {
  const off = [...compatibilityFlags, 'disallow_eval_during_startup'];
  const answers = [];
  for (const [name, flags] of [
    ['on', compatibilityFlags],
    ['off', off],
  ]) {
    const { answer } = await serveOwn(startupWorker(api), `startup-${name}-${index}`, flags);
    answers.push(answer === undefined ? undefined : JSON.parse(answer));
  }
  return startupOutcome(...answers);
}

async function probeStartup() {
  const outcomes = {};
  for (const [index, item] of startup.entries()) {
    outcomes[item.api] = await startupOf(item, index);
  }
  return outcomes;
}

async function probeGlobalScope() {
  const outcomes = {};
  for (let start = 0; start < globalScope.length; start += 8) {
    const batch = globalScope.slice(start, start + 8);
    const results = await Promise.all(batch.map((item, i) => startInGlobalScope(item, start + i)));
    batch.forEach(({ api }, i) => (outcomes[api] = results[i]));
  }
  return outcomes;
}

const server = spawn(binary, ['serve', path.join(directory, 'config.capnp')], { stdio: 'inherit' });
try {
  let response;
  for (let attempt = 0; !response && attempt < 50; attempt++) {
    response = await fetch(`http://127.0.0.1:${port}`).catch(() => undefined);
    if (!response) {
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  }
  const results = await response.json();
  const globalOutcomes = await probeGlobalScope();
  const startupOutcomes = await probeStartup();
  writeFileSync(
    resultsFile,
    JSON.stringify({
      ...results,
      globalScope: globalOutcomes,
      startup: startupOutcomes,
      version,
      compatibilityDate,
    }),
  );
} finally {
  server.kill();
}
