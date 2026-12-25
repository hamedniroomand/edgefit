// `node summarize.mjs <runtime> <pinned|latest> results.json [probesDirectory]` prints a job summary.
// For the latest channel it also writes `drift.json`, which the report job turns into an issue.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { compareOutcomes, proposeOverrides } from './compare.mjs';
import { pinnedVersion, readMatrix, readOverrides } from './data.mjs';
import { summarizeDisagreements } from './disagreements.mjs';
import { driftFor } from './drift.mjs';
import { domMissingApis, webMissingApis } from './web.mjs';

const [runtime, channel, resultsFile, probesDirectory] = process.argv.slice(2);
const {
  version,
  outcomes,
  mocked,
  globalScope = {},
  startup = {},
} = JSON.parse(readFileSync(resultsFile, 'utf8'));
// The netlify-min run checks the Deno version netlify-edge records, so its layer applies too.
const overrides =
  channel === 'netlify-min'
    ? { ...readOverrides(runtime), ...readOverrides('netlify-edge') }
    : readOverrides(runtime);

const section = (title, items) =>
  items.length > 0 ? [`### ${title}`, ...items.map(item => `- ${item}`), ''] : [];
const code = api => `\`${api}\``;

const heading = `## ${runtime} ${version} (${channel}, pinned ${pinnedVersion(runtime)})`;
// Netlify runs Deno; this run shows what the Deno data gets wrong for the version Netlify runs.
const intro =
  channel === 'netlify-min'
    ? [
        `The netlify-edge data records Deno ${version}, the version the production witness measured on Netlify, and the Deno data describes ${pinnedVersion(runtime)}. The APIs where they differ are grouped by module below, with the full list folded away. APIs added to Deno after ${version} are reported as supported on netlify-edge, with a note; this run informs a review and changes no data.`,
        '',
      ]
    : [];
const globalTitle = 'Entries that no longer stop a Worker in global scope';
const notStopped = Object.entries(globalScope)
  .filter(([, outcome]) => outcome !== 'stops')
  .map(([api, outcome]) => `${api}: ${outcome}`);
const startupTitle = 'Entries that no longer work only while a module loads';
const notGated = Object.entries(startup)
  .filter(([, outcome]) => outcome !== 'gated')
  .map(([api, outcome]) => `${api}: ${outcome}`);
const proposed = section('Proposed overrides', proposeOverrides(outcomes, overrides).map(code));
let lines;

if (channel === 'latest') {
  const drift = driftFor({
    runtime,
    pinned: pinnedVersion(runtime),
    latest: version,
    outcomes,
    mocked,
    overrides,
  });
  const sections = [
    { title: globalTitle, items: notStopped },
    { title: startupTitle, items: notGated },
  ].filter(({ items }) => items.length > 0);
  if (sections.length > 0) {
    drift.sections = sections;
  }
  writeFileSync('drift.json', `${JSON.stringify(drift, null, 2)}\n`);
  lines = [
    heading,
    '',
    ...section(
      'Marked missing in the data, but present in this release',
      drift.nowPresent.map(code),
    ),
    ...section('Curated stubs that now work (bump the pinned data)', drift.stubsNowWork.map(code)),
    ...section('Mocked entries that are now implemented', drift.mocksImplemented.map(code)),
    ...section('Recorded as loading, but missing in this release', drift.modulesGone.map(code)),
    ...section(globalTitle, notStopped.map(code)),
    ...section(startupTitle, notGated.map(code)),
    ...proposed,
  ];
} else {
  const disagreements = compareOutcomes(
    outcomes,
    overrides,
    readMatrix(runtime),
    new Set(webMissingApis(runtime)),
    new Set(domMissingApis(runtime)),
  );
  lines = [
    heading,
    '',
    ...intro,
    ...summarizeDisagreements(disagreements, outcomes),
    ...section(globalTitle, notStopped.map(code)),
    ...section(startupTitle, notGated.map(code)),
    ...proposed,
  ];
}
console.log(lines.length > 2 ? lines.join('\n') : `${lines.join('\n')}\nNo disagreements.\n`);

if (channel === 'pinned' && probesDirectory) {
  const sorted = Object.fromEntries(
    Object.entries(outcomes).sort(([a], [b]) => a.localeCompare(b)),
  );
  mkdirSync(probesDirectory, { recursive: true });
  writeFileSync(
    path.join(probesDirectory, `${runtime}.json`),
    `${JSON.stringify({ runtime, version, outcomes: sorted }, null, 2)}\n`,
  );
}
