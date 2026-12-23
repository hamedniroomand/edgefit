<script setup lang="ts">
  import { withBase } from 'vitepress';
  import { computed, onMounted, ref } from 'vue';

  import { data } from './results.data.ts';

  type Status = 'pass' | 'warn' | 'fail' | 'error' | 'unchecked';

  interface Row {
    name: string;
    file: string;
    resolved: string | null;
    summary: Record<string, Status>;
    main?: string;
    worst?: Record<string, { subpath: string; status: Status }>;
    worstExport?: Record<string, { subpath: string; name: string; status: Status }>;
    subpaths: number;
    error?: string;
    notes?: string;
    verified?: Record<string, 'verified' | 'confirmed'>;
  }

  interface Results {
    generatedAt: string;
    edgefit?: string;
    data: Record<string, string>;
    targets: string[];
    packages: Row[];
  }

  interface Verification {
    outcome: 'verified' | 'confirmed';
    kind: 'load' | 'reach';
    runtime: string;
    error?: string;
    api?: string;
  }

  interface Detail {
    verified?: Record<string, Verification>;
    entries: {
      subpath: string;
      results: Record<
        string,
        {
          status: Status;
          errors: number;
          warnings: number;
          message?: string;
          notes?: string[];
          exports?: { name: string; findings: { api: string; category: string }[] }[];
        }
      >;
    }[];
  }

  const symbols: Record<Status, string> = {
    pass: '✓',
    warn: '⚠',
    fail: '✗',
    error: '?',
    unchecked: '–',
  };
  const words: Record<Status, string> = {
    pass: 'passes',
    warn: 'warnings only',
    fail: 'fails',
    error: 'could not be checked',
    unchecked: 'not checked',
  };

  // Read at build time, so the table is in the static HTML for crawlers.
  const results = ref((data as Results | null) ?? undefined);
  const query = ref('');
  const target = ref('');
  const status = ref<Status | ''>('');
  const sortBy = ref<'name' | 'status'>('name');
  const open = ref('');
  const details = ref<Record<string, Detail | undefined>>({});
  // The file of the package whose subpaths are being fetched.
  const loading = ref('');

  const site = 'https://edgefit.kitdev.space';

  const rank: Record<Status, number> = { pass: 0, unchecked: 0, warn: 1, error: 2, fail: 3 };

  // A package that could not be installed or checked has no summary: it counts as `error`.
  function statuses(row: Row, key = ''): Status[] {
    if (row.error !== undefined) {
      return ['error'];
    }
    return key === '' ? Object.values(row.summary) : row.summary[key] ? [row.summary[key]] : [];
  }

  function worst(row: Row): number {
    return Math.max(-1, ...statuses(row).map(value => rank[value]));
  }

  const rows = computed(() => {
    const all = results.value?.packages ?? [];
    const filtered = all.filter(row => {
      if (query.value !== '' && !row.name.includes(query.value.trim().toLowerCase())) {
        return false;
      }
      if (status.value === '') {
        return true;
      }
      return statuses(row, target.value).includes(status.value);
    });
    return sortBy.value === 'name'
      ? filtered
      : filtered.toSorted((a, b) => worst(b) - worst(a) || a.name.localeCompare(b.name));
  });

  async function toggle(row: Row): Promise<void> {
    open.value = open.value === row.file ? '' : row.file;
    if (open.value !== '' && details.value[row.file] === undefined && row.error === undefined) {
      loading.value = row.file;
      const response = await fetch(withBase(`/packages/packages/${row.file}.json`));
      details.value[row.file] = response.ok ? ((await response.json()) as Detail) : undefined;
      loading.value = '';
    }
  }

  function cellTitle(row: Row, key: string): string {
    const overall = row.summary[key];
    const parts = [`${key}: ${overall ? words[overall] : ''}`];
    if (row.main !== undefined) {
      parts.push(`main entry ${row.main}`);
    }
    const worst = row.worst?.[key];
    if (worst !== undefined) {
      parts.push(`worst subpath ${worst.subpath} ${words[worst.status]}`);
    }
    const worstExport = row.worstExport?.[key];
    if (worstExport !== undefined) {
      parts.push(
        `worst export ${worstExport.name} of ${worstExport.subpath} ${words[worstExport.status]}`,
      );
    }
    if (row.verified?.[key] === 'verified') {
      parts.push('verified: a run on the runtime agreed with this result');
    }
    return parts.join(', ');
  }

  // One line for each runtime that ran the package.
  function verifyLine(key: string, cell: Verification): string {
    if (cell.outcome === 'confirmed') {
      return `${key}: fails on ${cell.runtime}, but on a different error first: ${cell.error ?? ''}`;
    }
    return cell.api === undefined
      ? `${key}: verified on ${cell.runtime}, the main entry loaded`
      : `${key}: verified on ${cell.runtime}, the ${cell.kind} threw ${cell.error ?? ''} from ${cell.api}`;
  }

  const verifyLines = computed(() =>
    Object.entries(details.value[open.value]?.verified ?? {}).map(([key, cell]) =>
      verifyLine(key, cell),
    ),
  );

  // What the check did not cover, with the subpaths that have it.
  const notes = computed(() => {
    const bySubpaths = new Map<string, Set<string>>();
    for (const entry of details.value[open.value]?.entries ?? []) {
      for (const result of Object.values(entry.results)) {
        for (const note of result.notes ?? []) {
          bySubpaths.set(note, (bySubpaths.get(note) ?? new Set<string>()).add(entry.subpath));
        }
      }
    }
    return [...bySubpaths].map(([note, subpaths]) => `${note}: ${[...subpaths].join(', ')}`);
  });

  // The findings that only some exports reach, one line for each export of a subpath on a target.
  const exportLines = computed(() =>
    (details.value[open.value]?.entries ?? []).flatMap(entry =>
      Object.entries(entry.results).flatMap(([key, result]) =>
        (result.exports ?? []).map(
          item =>
            `${entry.subpath} on ${key}, only through ${item.name}: ${item.findings.map(finding => `${finding.category} ${finding.api}`).join(', ')}`,
        ),
      ),
    ),
  );

  const failing = computed(() =>
    (details.value[open.value]?.entries ?? []).filter(entry =>
      Object.values(entry.results).some(result => result.status !== 'pass'),
    ),
  );

  function markdown(row: Row): string {
    const link = `${site}/packages/#${row.file}`;
    return `[![edgefit](${site}/packages/badges/${row.file}.svg)](${link})`;
  }

  onMounted(async () => {
    const hash = decodeURIComponent(window.location.hash.slice(1));
    const row = results.value?.packages.find(item => item.file === hash);
    if (row !== undefined) {
      query.value = '';
      await toggle(row);
    }
  });
</script>

<template>
  <div class="ef-packages">
    <p
      v-if="results === undefined"
      class="ef-packages-empty"
    >
      No results are published yet. They come from the weekly
      <code>Package table</code> workflow and appear here after the next docs build.
    </p>
    <template v-else>
      <p class="ef-packages-meta">
        Checked {{ results.generatedAt.slice(0, 10) }} with edgefit {{ results.edgefit }}. Data:
        <span
          v-for="(version, runtime) in results.data"
          :key="runtime"
          >{{ runtime }} {{ version }};
        </span>
        <a :href="withBase('/guide/packages')">What a pass means</a>
      </p>
      <p class="ef-packages-legend">
        The first mark is the result of the main entry, which is what an import of the package gets.
        A second, smaller mark is the worst subpath, when it is worse. A third is the worst export,
        when an export has findings that the first mark does not count. The status filter and the
        sort use the first mark. A package without a main entry shows its worst subpath, unless its
        row names the subpath that stands for it.
      </p>
      <p class="ef-packages-legend">
        ✔ verified: the package ran on that runtime and the run agreed with the row. For a pass, its
        main entry loaded. For a failure, the run threw the error of the finding.
      </p>
      <div class="ef-packages-controls">
        <input
          v-model="query"
          type="search"
          placeholder="Search packages"
          aria-label="Search packages"
        />
        <select
          v-model="target"
          aria-label="Target"
        >
          <option value="">Any target</option>
          <option
            v-for="key in results.targets"
            :key="key"
            :value="key"
          >
            {{ key }}
          </option>
        </select>
        <select
          v-model="status"
          aria-label="Status"
        >
          <option value="">Any status</option>
          <option
            v-for="(word, key) in words"
            :key="key"
            :value="key"
          >
            {{ word }}
          </option>
        </select>
        <select
          v-model="sortBy"
          aria-label="Sort"
        >
          <option value="name">Sort by name</option>
          <option value="status">Worst first</option>
        </select>
      </div>
      <div
        class="ef-packages-scroll"
        tabindex="0"
        role="region"
        aria-label="Package results"
      >
        <table class="ef-packages-table">
          <thead>
            <tr>
              <th scope="col">Package</th>
              <th scope="col">Version</th>
              <th
                v-for="key in results.targets"
                :key="key"
                scope="col"
                class="ef-packages-target"
              >
                {{ key }}
              </th>
            </tr>
          </thead>
          <tbody>
            <template
              v-for="row in rows"
              :key="row.file"
            >
              <tr
                :id="row.file"
                class="ef-packages-row"
                @click="toggle(row)"
              >
                <td class="ef-packages-name">
                  <a
                    :href="`#${row.file}`"
                    :aria-expanded="open === row.file"
                    @click.prevent.stop="toggle(row)"
                    >{{ row.name }}</a
                  >
                </td>
                <td class="ef-packages-version">{{ row.resolved ?? '' }}</td>
                <td
                  v-if="row.error !== undefined"
                  :colspan="results.targets.length"
                  class="ef-packages-unchecked"
                >
                  could not be checked
                </td>
                <td
                  v-for="key in row.error === undefined ? results.targets : []"
                  v-else
                  :key="key"
                  :title="cellTitle(row, key)"
                  class="ef-packages-cell"
                >
                  <template v-if="row.summary[key]">
                    <span :class="`ef-status-${row.summary[key]}`">{{
                      symbols[row.summary[key]]
                    }}</span>
                    <span
                      v-if="row.worst?.[key]"
                      :class="[`ef-status-${row.worst[key].status}`, 'ef-worst']"
                      >{{ symbols[row.worst[key].status] }}</span
                    >
                    <span
                      v-if="row.worstExport?.[key]"
                      :class="[`ef-status-${row.worstExport[key].status}`, 'ef-worst']"
                      >{{ symbols[row.worstExport[key].status] }}</span
                    >
                    <span
                      v-if="row.verified?.[key] === 'verified'"
                      class="ef-verified"
                      >✔</span
                    >
                  </template>
                </td>
              </tr>
              <tr
                v-if="open === row.file"
                class="ef-packages-detail"
              >
                <td :colspan="results.targets.length + 2">
                  <p v-if="row.error !== undefined">{{ row.error }}</p>
                  <p v-if="row.notes">{{ row.notes }}</p>
                  <p
                    v-if="loading === row.file"
                    role="status"
                  >
                    Loading the subpaths.
                  </p>
                  <p v-if="details[row.file]">
                    {{ details[row.file]?.entries.length }} subpaths checked,
                    {{ failing.length }} not a pass.
                  </p>
                  <table
                    v-if="failing.length > 0"
                    class="ef-packages-subtable"
                  >
                    <thead>
                      <tr>
                        <th>Subpath</th>
                        <th
                          v-for="key in results.targets"
                          :key="key"
                        >
                          {{ key }}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr
                        v-for="entry in failing"
                        :key="entry.subpath"
                      >
                        <td>
                          <code>{{ entry.subpath }}</code>
                        </td>
                        <td
                          v-for="key in results.targets"
                          :key="key"
                          :title="entry.results[key]?.message"
                        >
                          <template v-if="entry.results[key]">
                            {{ symbols[entry.results[key].status] }}
                            <small
                              v-if="
                                entry.results[key].status !== 'pass' &&
                                entry.results[key].status !== 'error' &&
                                entry.results[key].status !== 'unchecked'
                              "
                            >
                              {{ entry.results[key].errors }} errors,
                              {{ entry.results[key].warnings }} warnings
                            </small>
                          </template>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <p
                    v-for="line in exportLines"
                    :key="line"
                  >
                    {{ line }}
                  </p>
                  <p
                    v-for="line in verifyLines"
                    :key="line"
                  >
                    {{ line }}
                  </p>
                  <p
                    v-for="note in notes"
                    :key="note"
                  >
                    {{ note }}
                  </p>
                  <p v-if="row.error === undefined">
                    Badge:
                    <code>{{ markdown(row) }}</code>
                  </p>
                  <p v-if="row.error === undefined">
                    Findings for your own app:
                    <code>npx edgefit check</code>, since what you import may be narrower.
                  </p>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
      <p
        v-if="rows.length === 0"
        class="ef-packages-none"
      >
        No package matches.
      </p>
    </template>
  </div>
</template>

<style scoped>
  /*
   * The package table sits in a calm docs page: paper by day, the dark mat at night. Status text
   * uses the status colours; the first mark of each cell carries a pin head of its colour.
   */
  .ef-packages {
    --ef-pk-warn: #8a6a00;
    --ef-pk-warn-pin: var(--ef-tape);
    margin-top: 24px;
  }

  :global(.dark .ef-packages) {
    --ef-pk-warn: #f2c94c;
  }

  .ef-packages-meta,
  .ef-packages-legend,
  .ef-packages-empty {
    color: var(--vp-c-text-2);
    font-size: 15px;
    line-height: 1.6;
  }

  .ef-packages-meta span {
    font-family: var(--vp-font-family-mono);
    font-size: 13.5px;
  }

  .ef-packages-controls {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin: 22px 0 16px;
  }

  .ef-packages-controls input,
  .ef-packages-controls select {
    min-height: 44px;
    padding: 0 12px;
    border: 1px solid var(--ef-control-edge);
    border-radius: var(--ef-radius-control);
    background-color: var(--ef-paper);
    color: var(--ef-paper-ink);
    font-family: var(--vp-font-family-base);
    font-size: 15px;
    transition: border-color var(--ef-dur-fast) var(--ef-ease-out);
  }

  .ef-packages-controls input {
    flex: 1 1 220px;
    min-width: 0;
  }

  .ef-packages-controls input::placeholder {
    color: var(--ef-paper-ink-2);
    opacity: 1;
  }

  .ef-packages-controls select {
    flex: 0 1 auto;
    padding-right: 30px;
    appearance: none;
    background-image:
      linear-gradient(45deg, transparent 50%, currentcolor 50%),
      linear-gradient(-45deg, transparent 50%, currentcolor 50%);
    background-position:
      calc(100% - 17px) 50%,
      calc(100% - 12px) 50%;
    background-repeat: no-repeat;
    background-size: 5px 5px;
    cursor: pointer;
  }

  @media (hover: hover) and (pointer: fine) {
    .ef-packages-controls input:hover,
    .ef-packages-controls select:hover {
      border-color: var(--ef-paper-ink-2);
    }
  }

  .ef-packages-controls input:focus-visible,
  .ef-packages-controls select:focus-visible,
  .ef-packages-scroll:focus-visible {
    outline: 2px solid var(--ef-focus);
    outline-offset: 2px;
  }

  /* The table scrolls inside its own box on a phone, so the page never does. */
  .ef-packages-scroll {
    container: ef-packages / inline-size;
    overflow-x: auto;
    border: 1px solid var(--ef-paper-edge);
    border-radius: var(--ef-radius-paper);
    background: var(--ef-paper);
    box-shadow: 0 1px 1px rgb(20 32 43 / 0.06);
    overscroll-behavior-x: contain;
  }

  .ef-packages-table {
    display: table;
    width: 100%;
    min-width: 540px;
    margin: 0;
    border: 0;
    border-radius: 0;
    border-collapse: separate;
    border-spacing: 0;
    overflow: visible;
    color: var(--ef-paper-ink);
  }

  .ef-packages-table th,
  .ef-packages-table td {
    padding: 9px 14px;
    border: 0;
    border-bottom: 1px solid var(--ef-paper-rule);
    background-color: var(--ef-paper);
    font-size: 15px;
    /* Whole pixels, so the sticky first column lines up with its row rules. */
    line-height: 22px;
    text-align: left;
    transition: background-color var(--ef-dur-fast) var(--ef-ease-out);
  }

  .ef-packages-table th {
    padding-top: 11px;
    padding-bottom: 11px;
    background-color: var(--ef-paper-2);
    color: var(--ef-paper-ink);
    font-family: var(--vp-font-family-base);
    font-size: 13.5px;
    font-weight: 600;
    white-space: nowrap;
  }

  .ef-packages-table th.ef-packages-target {
    font-family: var(--vp-font-family-mono);
    font-size: 13px;
    font-weight: 400;
    text-align: center;
  }

  /* The package names stay in view while the marks scroll sideways. */
  .ef-packages-table > thead > tr > th:first-child,
  .ef-packages-table > tbody > tr > td:first-child {
    position: sticky;
    left: 0;
    z-index: 1;
  }

  .ef-packages-table > tbody > tr:last-child > td {
    border-bottom: 0;
  }

  .ef-packages-row {
    cursor: pointer;
  }

  @media (hover: hover) and (pointer: fine) {
    .ef-packages-row:hover > td {
      background-color: var(--ef-paper-2);
    }
  }

  .ef-packages-name a {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--vp-c-brand-1);
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
  }

  /* A small fold that opens with the row. */
  .ef-packages-name a::after {
    content: '';
    width: 6px;
    height: 6px;
    border-right: 1.6px solid currentcolor;
    border-bottom: 1.6px solid currentcolor;
    opacity: 0.6;
    rotate: -45deg;
    transition: rotate var(--ef-dur-fast) var(--ef-ease-out);
  }

  .ef-packages-name a[aria-expanded='true']::after {
    rotate: 45deg;
  }

  @media (hover: hover) and (pointer: fine) {
    .ef-packages-name a:hover {
      text-decoration: underline;
      text-decoration-thickness: 2px;
      text-underline-offset: 3px;
    }
  }

  .ef-packages-name a:focus-visible {
    border-radius: 2px;
    outline: 2px solid var(--ef-focus);
    outline-offset: 2px;
  }

  .ef-packages-version {
    color: var(--ef-paper-ink-2);
    font-family: var(--vp-font-family-mono);
    font-size: 13.5px;
    white-space: nowrap;
  }

  .ef-packages-table .ef-packages-version {
    font-size: 13.5px;
  }

  .ef-packages-cell {
    text-align: center;
    white-space: nowrap;
  }

  .ef-packages-table .ef-packages-unchecked {
    color: var(--ef-status-unknown);
    text-align: center;
  }

  /* The marks. The first gets a pin head; the smaller ones after it are the worst subpath and export. */
  .ef-packages-cell [class^='ef-status-'] {
    font-weight: 700;
  }

  .ef-packages-cell [class^='ef-status-']:not(.ef-worst)::before {
    content: '';
    display: inline-block;
    width: 9px;
    height: 9px;
    margin-right: 6px;
    border-radius: 50%;
    background: var(--ef-pk-pin, var(--ef-pearl));
    box-shadow:
      0 0 0 1.4px var(--ef-ink),
      inset -2px -2px 0 rgb(0 0 0 / 0.18);
    vertical-align: 1px;
  }

  .ef-worst {
    margin-left: 3px;
    font-size: 0.78em;
  }

  .ef-verified {
    margin-left: 4px;
    color: var(--ef-status-fit);
    font-size: 0.78em;
  }

  .ef-status-pass {
    --ef-pk-pin: var(--ef-fit-pin);
    color: var(--ef-status-fit);
  }

  .ef-status-warn {
    --ef-pk-pin: var(--ef-pk-warn-pin);
    color: var(--ef-pk-warn);
  }

  .ef-status-fail {
    --ef-pk-pin: var(--ef-unsupported-pin);
    color: var(--ef-status-unsupported);
  }

  .ef-status-error,
  .ef-status-unchecked {
    --ef-pk-pin: var(--ef-unknown-pin);
    color: var(--ef-status-unknown);
  }

  /* An opened row: a slip of the subpaths and notes, a shade darker than the table. */
  .ef-packages-detail > td {
    padding: 14px 18px 16px;
    background-color: var(--ef-paper-2);
    color: var(--ef-paper-ink);
    font-size: 14.5px;
  }

  .ef-packages-table > tbody > .ef-packages-detail > td:first-child {
    position: static;
  }

  /* The notes stay in the visible width of the box, even when the table is wider and scrolled. */
  .ef-packages-detail > td > * {
    position: sticky;
    left: 18px;
    max-width: min(72ch, calc(100cqi - 36px));
  }

  .ef-packages-detail p {
    margin: 6px 0;
    color: var(--ef-paper-ink);
    font-size: 14.5px;
    line-height: 1.55;
    overflow-wrap: anywhere;
  }

  .ef-packages-detail code {
    padding: 1px 5px;
    border-radius: 3px;
    background: var(--ef-paper);
    color: var(--ef-paper-ink);
    font-family: var(--vp-font-family-mono);
    font-size: 0.88em;
  }

  .ef-packages-subtable {
    display: block;
    width: max-content;
    margin: 10px 0;
    border: 1px solid var(--ef-paper-rule);
    border-radius: var(--ef-radius-paper);
    border-collapse: separate;
    border-spacing: 0;
    overflow-x: auto;
  }

  .ef-packages-detail > td > .ef-packages-subtable {
    max-width: calc(100cqi - 36px);
  }

  .ef-packages-subtable th,
  .ef-packages-subtable td {
    padding: 6px 12px;
    border: 0;
    border-bottom: 1px solid var(--ef-paper-rule);
    background: var(--ef-paper);
    font-size: 13.5px;
    line-height: 1.45;
    white-space: nowrap;
  }

  .ef-packages-subtable th {
    background: var(--ef-paper-2);
    font-weight: 600;
  }

  .ef-packages-subtable tr:last-child td {
    border-bottom: 0;
  }

  .ef-packages-subtable small {
    margin-left: 4px;
    color: var(--ef-paper-ink-2);
    font-size: 12.5px;
  }

  .ef-packages-none {
    color: var(--vp-c-text-2);
    font-size: 15px;
  }

  @media (width < 640px) {
    .ef-packages-controls select {
      flex: 1 1 calc(50% - 5px);
      min-width: 0;
    }

    .ef-packages-table {
      min-width: 0;
    }

    /* A rule on the sticky column, so the marks visibly slide under it. */
    .ef-packages-table > thead > tr > th:first-child,
    .ef-packages-table > tbody > tr:not(.ef-packages-detail) > td:first-child {
      box-shadow: inset -1px 0 var(--ef-paper-rule);
    }

    .ef-packages-table th,
    .ef-packages-table td {
      padding: 9px 8px;
    }

    .ef-packages-table td {
      font-size: 14px;
      line-height: 20px;
    }

    /* Long names wrap, so the marks come into view sooner. */
    .ef-packages-name a {
      display: inline;
      white-space: normal;
      overflow-wrap: break-word;
    }

    .ef-packages-name a::after {
      display: inline-block;
      margin-left: 6px;
      vertical-align: 2px;
    }

    .ef-packages-table .ef-packages-version {
      font-size: 12.5px;
    }
  }
</style>
