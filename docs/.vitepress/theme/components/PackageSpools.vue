<script setup lang="ts">
  import { withBase } from 'vitepress';
  import { computed, ref } from 'vue';

  import { data } from './spools.data.ts';
  import type { SpoolStatus } from './spools.data.ts';
  import Tack from './tack/Tack.vue';

  import '../widgets.css';

  // The same words as the package table.
  const WORDS: Record<SpoolStatus, string> = {
    pass: 'passes',
    warn: 'warnings only',
    fail: 'fails',
    error: 'could not be checked',
    unchecked: 'not checked',
  };

  // The spool's thread runs between the flanges, from y 18 to y 146 of its drawing.
  const CORE_TOP = 18;
  const CORE_BOTTOM = 146;
  const CORE = CORE_BOTTOM - CORE_TOP;

  // The table names a package that fails on more targets than this with a count, not a list.
  const LIST_LIMIT = 6;

  const spools = data;
  const total = spools?.packages.length ?? 0;

  function count(target: number, status: SpoolStatus): number {
    return spools?.packages.filter(item => item.summary[target] === status).length ?? 0;
  }

  function verifiedCount(target: number): number {
    return spools?.packages.filter(item => item.verified[target]).length ?? 0;
  }

  function list(names: string[]): string {
    return names.length < 2
      ? names.join('')
      : `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`;
  }

  const rows = computed(() =>
    (spools?.targets ?? []).map((target, index) => {
      const pass = count(index, 'pass');
      const warn = count(index, 'warn');
      const fail = count(index, 'fail');
      const other = total - pass - warn - fail;
      const passHeight = (CORE * pass) / Math.max(total, 1);
      const warnHeight = warn === 0 ? 0 : Math.max(3, (CORE * warn) / Math.max(total, 1));
      return {
        target,
        pass,
        warn,
        fail,
        other,
        verified: verifiedCount(index),
        passTop: CORE_BOTTOM - passHeight,
        passHeight,
        warnTop: CORE_BOTTOM - passHeight - warnHeight,
        warnHeight,
        winds: Array.from(
          { length: Math.floor(passHeight / 5) },
          (_, line) => CORE_BOTTOM - 5 * (line + 1),
        ),
      };
    }),
  );

  const verifiedTotal = computed(() => rows.value.reduce((sum, row) => sum + row.verified, 0));

  // The tags show the target with the most failures; the note under them names the others.
  const worst = computed(() => {
    let best: (typeof rows.value)[number] | null = null;
    for (const row of rows.value) {
      if (best === null || row.fail > best.fail) {
        best = row;
      }
    }
    return best;
  });

  const worstNames = computed(() => {
    const at = spools?.targets.indexOf(worst.value?.target ?? '') ?? -1;
    return (spools?.packages ?? [])
      .filter(item => item.summary[at] === 'fail')
      .map(item => item.name);
  });

  const others = computed(() =>
    rows.value
      .filter(row => row.target !== worst.value?.target)
      .map(row => {
        const at = spools?.targets.indexOf(row.target) ?? -1;
        const names = (spools?.packages ?? [])
          .filter(item => item.summary[at] === 'fail')
          .map(item => item.name);
        if (names.length === 0) {
          return `On ${row.target}, none fail.`;
        }
        const verb = names.length === 1 ? 'fails' : 'fail';
        return names.length > LIST_LIMIT
          ? `On ${row.target}, ${names.length} fail.`
          : `On ${row.target}, ${names.length} ${verb}: ${list(names)}.`;
      })
      .join(' '),
  );

  // ---- Stitches: pointing at one, or moving along a row with the keys, reads it out. ----

  const cursor = ref<number[]>((spools?.targets ?? []).map(() => 0));
  const current = ref<{ row: number; index: number } | undefined>(undefined);

  function describe(row: number, index: number): string {
    const item = spools?.packages[index];
    const target = spools?.targets[row];
    if (item === undefined || target === undefined) {
      return '';
    }
    const status = item.summary[row] ?? 'unchecked';
    return `${item.name} on ${target}: ${WORDS[status]}, ${item.verified[row] ? 'verified' : 'not verified'}`;
  }

  const readout = computed(() => {
    if (current.value === undefined) {
      return null;
    }
    const { row, index } = current.value;
    return {
      text: describe(row, index),
      href: withBase(`/packages/#${spools?.packages[index]?.file ?? ''}`),
      name: spools?.packages[index]?.name ?? '',
    };
  });

  function select(row: number, index: number): void {
    const last = total - 1;
    const next = Math.min(last, Math.max(0, index));
    cursor.value[row] = next;
    current.value = { row, index: next };
  }

  // A touch drag keeps the pointer captured on the row, so the stitch is found by its position.
  function point(row: number, event: PointerEvent): void {
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    const parent = hit?.parentElement;
    if (hit === null || parent !== event.currentTarget) {
      return;
    }
    select(row, [...parent.children].indexOf(hit));
  }

  const STEPS: Record<string, number> = {
    ArrowRight: 1,
    ArrowUp: 1,
    ArrowLeft: -1,
    ArrowDown: -1,
    PageUp: 10,
    PageDown: -10,
  };

  function key(row: number, event: KeyboardEvent): void {
    const at = cursor.value[row] ?? 0;
    let next: number | undefined;
    if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = total - 1;
    } else if (event.key in STEPS) {
      next = at + (STEPS[event.key] ?? 0);
    }
    if (next !== undefined) {
      event.preventDefault();
      select(row, next);
    }
  }
</script>

<template>
  <div class="ef-fitted">
    <template v-if="spools">
      <p class="ef-fitted-meta">
        {{ total }} packages, checked {{ spools.generatedAt }} with edgefit {{ spools.edgefit }}.
      </p>

      <ul class="ef-fitted-row">
        <li
          v-for="row in rows"
          :key="row.target"
          class="ef-bigspool"
          :data-target="row.target"
        >
          <svg
            class="ef-bigspool-art"
            viewBox="0 0 120 168"
            aria-hidden="true"
          >
            <ellipse
              class="ef-bigspool-shadow"
              cx="60"
              cy="162"
              rx="54"
              ry="5"
            />
            <rect
              class="ef-bigspool-core"
              x="36"
              :y="CORE_TOP"
              width="48"
              :height="CORE"
            />
            <path
              class="ef-bigspool-grain"
              :d="`M44 ${CORE_TOP}V${CORE_BOTTOM}M76 ${CORE_TOP}V${CORE_BOTTOM}`"
            />
            <rect
              v-if="row.warnHeight > 0"
              class="ef-bigspool-warn"
              x="22"
              :y="row.warnTop"
              width="76"
              :height="row.warnHeight"
            />
            <rect
              class="ef-bigspool-thread"
              x="18"
              :y="row.passTop"
              width="84"
              :height="row.passHeight"
            />
            <path
              class="ef-bigspool-wind"
              :d="row.winds.map(y => `M18 ${y}h84`).join('')"
            />
            <rect
              class="ef-bigspool-shine"
              x="26"
              :y="row.passTop"
              width="8"
              :height="row.passHeight"
            />
            <path
              class="ef-bigspool-end"
              :d="`M102 ${row.passTop + 22}c14 6 16 44 4 ${CORE_BOTTOM - row.passTop - 30}`"
            />
            <rect
              class="ef-bigspool-flange is-top"
              x="8"
              y="6"
              width="104"
              height="13"
              rx="3"
            />
            <ellipse
              class="ef-bigspool-hole"
              cx="60"
              cy="12.5"
              rx="12"
              ry="3.2"
            />
            <rect
              class="ef-bigspool-flange"
              x="8"
              :y="CORE_BOTTOM"
              width="104"
              height="13"
              rx="3"
            />
          </svg>
          <div class="ef-bigspool-label">
            <h3 class="ef-bigspool-name">
              <code>{{ row.target }}</code>
            </h3>
            <ul class="ef-bigspool-counts">
              <li class="ef-bigspool-count"><b>{{ row.pass }}</b> pass</li>
              <li class="ef-bigspool-count"><b>{{ row.warn }}</b> warnings only</li>
              <li class="ef-bigspool-count"><b>{{ row.fail }}</b> fail</li>
              <li
                v-if="row.other > 0"
                class="ef-bigspool-count"
              >
                <b>{{ row.other }}</b> not checked
              </li>
            </ul>
          </div>
        </li>
      </ul>

      <section class="ef-seams ef-w-paper">
        <h3 class="ef-seams-title">One stitch per package</h3>
        <p class="ef-seams-text">
          Each row is one runtime, with the packages in the order of the table. A filled stitch was
          verified: the package ran on that runtime and the run agreed.
          {{ verifiedTotal }} of {{ total * rows.length }} results were verified.
        </p>

        <div class="ef-seams-rows">
          <div
            v-for="(row, rowIndex) in rows"
            :key="row.target"
            class="ef-seam"
          >
            <code
              :id="`ef-seam-${row.target}`"
              class="ef-seam-name"
              >{{ row.target }}</code
            >
            <div
              class="ef-seam-stitches"
              role="slider"
              tabindex="0"
              :aria-labelledby="`ef-seam-${row.target}`"
              aria-valuemin="1"
              :aria-valuemax="total"
              :aria-valuenow="(cursor[rowIndex] ?? 0) + 1"
              :aria-valuetext="describe(rowIndex, cursor[rowIndex] ?? 0)"
              @pointerdown="point(rowIndex, $event)"
              @pointermove="point(rowIndex, $event)"
              @focus="select(rowIndex, cursor[rowIndex] ?? 0)"
              @keydown="key(rowIndex, $event)"
            >
              <i
                v-for="(item, index) in spools.packages"
                :key="item.file"
                class="ef-st"
                :class="[
                  `is-${item.summary[rowIndex]}`,
                  {
                    'is-v': item.verified[rowIndex],
                    'is-cur': current?.row === rowIndex && current.index === index,
                  },
                ]"
              />
            </div>
            <span class="ef-seam-count"
              >{{ row.verified }}/{{ total }} <span class="ef-seam-count-word">verified</span></span
            >
          </div>
        </div>

        <div class="ef-seams-foot">
          <ul
            class="ef-seams-key"
            aria-label="Key"
          >
            <li class="ef-seams-key-item">
              <i
                class="ef-st is-pass is-v"
                aria-hidden="true"
              />pass
            </li>
            <li class="ef-seams-key-item">
              <i
                class="ef-st is-warn is-v"
                aria-hidden="true"
              />warnings only
            </li>
            <li class="ef-seams-key-item">
              <i
                class="ef-st is-fail is-v"
                aria-hidden="true"
              />fail
            </li>
            <li class="ef-seams-key-item">
              <i
                class="ef-st is-pass"
                aria-hidden="true"
              />not verified
            </li>
          </ul>
          <p class="ef-seams-readout">
            <template v-if="readout">
              <span class="ef-seams-readout-text">{{ readout.text }}.</span>
              <a
                class="ef-seams-readout-link"
                :href="readout.href"
                >Open {{ readout.name }} in the table</a
              >
            </template>
            <template v-else>
              <span class="ef-seams-hint-fine"
                >Point at a stitch, or focus a row and use the arrow keys.</span
              >
              <span class="ef-seams-hint-touch"
                >Slide a finger along a row to read each stitch.</span
              >
            </template>
          </p>
        </div>
      </section>

      <div
        v-if="worst && worstNames.length > 0"
        class="ef-fitted-tags"
      >
        <h3 class="ef-fitted-tags-title">Fails on {{ worst.target }}</h3>
        <ul class="ef-tags">
          <li
            v-for="name in worstNames"
            :key="name"
            class="ef-tag"
          >
            <code>{{ name }}</code>
          </li>
        </ul>
        <p
          v-if="others"
          class="ef-fitted-note"
        >
          {{ others }}
        </p>
        <a
          class="ef-fitted-link"
          :href="withBase('/packages/')"
          >See all {{ total }} packages in the table</a
        >
      </div>
    </template>

    <div
      v-else
      class="ef-fitted-empty ef-w-paper"
    >
      <div class="ef-fitted-empty-tack">
        <Tack
          pose="sleep"
          :follow="false"
        />
      </div>
      <p class="ef-fitted-empty-text">
        No package results in this build yet. They come from a weekly workflow and appear after the
        next docs build.
        <a
          class="ef-fitted-empty-link"
          :href="withBase('/guide/packages')"
          >Read how packages are checked</a
        >
      </p>
    </div>
  </div>
</template>

<style scoped>
  .ef-fitted {
    color: var(--ef-on-mat);
  }

  .ef-fitted-meta {
    max-width: none;
    margin: -12px 0 30px;
    color: var(--ef-on-mat-2);
    font-size: 16px;
    line-height: 1.5;
  }

  /* ---- One big spool per target, wound to its pass count. ---- */

  .ef-fitted-row {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 28px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .ef-bigspool {
    display: grid;
    grid-template-columns: 120px minmax(0, 1fr);
    gap: 20px;
    align-items: center;
    margin: 0;
  }

  .ef-bigspool-art {
    display: block;
    width: 120px;
    height: auto;
    overflow: visible;
  }

  .ef-bigspool-shadow {
    fill: #0b3322;
    opacity: 0.42;
  }

  .ef-bigspool-core {
    fill: #d9b98c;
    stroke: var(--ef-ink);
    stroke-width: 2.5;
  }

  .ef-bigspool-grain {
    stroke: #b8946a;
    stroke-width: 2.5;
  }

  .ef-bigspool-thread {
    fill: var(--target);
    stroke: var(--ef-ink);
    stroke-width: 2.5;
  }

  .ef-bigspool-wind {
    stroke: #000000;
    stroke-opacity: 0.2;
    stroke-width: 1.2;
  }

  .ef-bigspool-shine {
    fill: #ffffff;
    opacity: 0.2;
  }

  .ef-bigspool-warn {
    fill: #f2c94c;
    stroke: var(--ef-ink);
    stroke-width: 1.6;
  }

  .ef-bigspool-end {
    fill: none;
    stroke: var(--target);
    stroke-linecap: round;
    stroke-width: 2.5;
  }

  .ef-bigspool-flange {
    fill: #b88d58;
    stroke: var(--ef-ink);
    stroke-width: 2.5;
  }

  .ef-bigspool-flange.is-top {
    fill: #c9a06a;
  }

  .ef-bigspool-hole {
    fill: #7c5a35;
  }

  .ef-bigspool-name {
    margin: 0 0 6px;
    padding: 0;
    font-size: 20px;
    line-height: 1.3;
  }

  .ef-bigspool-name code {
    padding: 0;
    background: none;
    color: var(--ef-on-mat);
    font-family: var(--vp-font-family-mono);
    font-size: 20px;
  }

  .ef-bigspool-counts {
    display: grid;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .ef-bigspool-count {
    margin: 0;
    color: var(--ef-on-mat-2);
    font-size: 16px;
    line-height: 1.4;
  }

  .ef-bigspool-count b {
    display: inline-block;
    min-width: 2.2ch;
    margin-right: 6px;
    color: var(--ef-on-mat);
    font-family: var(--ef-font-display);
    font-size: 28px;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    line-height: 1.1;
  }

  /* ---- The seam strip: one stitch per package and runtime. ---- */

  .ef-seams {
    container-type: inline-size;
    margin-top: 48px;
    padding: 30px 32px 24px;
  }

  .ef-seams-title,
  .ef-fitted-tags-title {
    margin: 0;
    padding: 0;
    font-family: var(--ef-font-display);
    font-size: 24px;
    font-weight: 800;
    font-stretch: 106%;
    letter-spacing: -0.01em;
    line-height: 1.15;
  }

  .ef-seams-text {
    max-width: 68ch;
    margin: 10px 0 0;
    color: var(--ef-paper-ink-2);
    font-size: 16px;
    line-height: 1.6;
  }

  .ef-seams-rows {
    display: grid;
    gap: 14px;
    margin-top: 22px;
  }

  .ef-seam {
    display: grid;
    grid-template-columns: 84px minmax(0, 1fr) 128px;
    gap: 14px;
    align-items: center;
  }

  .ef-seam-name {
    padding: 0;
    background: none;
    color: var(--ef-paper-ink);
    font-family: var(--vp-font-family-mono);
    font-size: 15px;
  }

  /* Stitch colours on paper. Each clears 3:1 against the paper in both schemes. */
  .ef-seams {
    --ef-st-pass: var(--ef-status-fit);
    --ef-st-warn: #8a6a00;
    --ef-st-fail: var(--ef-status-unsupported);
    --ef-st-none: var(--ef-status-unknown);
    --ef-st-width: 3.4px;
  }

  :global(.dark .ef-seams) {
    --ef-st-warn: #f2c94c;
  }

  .ef-seam-stitches {
    --ef-cols: 130;
    position: relative;
    display: grid;
    grid-template-columns: repeat(var(--ef-cols), minmax(0, 1fr));
    align-items: center;
    min-height: 44px;
    padding: 0 4px;
    border-radius: 4px;
    cursor: crosshair;
    touch-action: pan-y;
  }

  /* The seam line the stitches sit on. */
  .ef-seam-stitches::before {
    content: '';
    position: absolute;
    top: 50%;
    right: 0;
    left: 0;
    border-top: 1.5px dashed var(--ef-paper-rule);
  }

  .ef-seam-stitches:focus-visible {
    outline: 2px solid var(--ef-focus);
    outline-offset: 2px;
  }

  .ef-st {
    position: relative;
    display: block;
    height: 22px;
    color: var(--ef-st-none);
  }

  .ef-st::before,
  .ef-st::after {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 50%;
    width: var(--ef-st-width);
    margin-left: calc(var(--ef-st-width) / -2);
    border-radius: 2px;
    background: currentcolor;
    rotate: 20deg;
  }

  .ef-st::before {
    content: '';
  }

  .ef-st.is-pass {
    color: var(--ef-st-pass);
  }

  /* A warning is a broken stitch; a failure is a cross stitch. Shape tells them apart, not only colour. */
  .ef-st.is-warn {
    color: var(--ef-st-warn);
  }

  .ef-st.is-warn::before {
    mask: linear-gradient(#000 0 38%, transparent 38% 62%, #000 62%);
  }

  .ef-st.is-fail {
    color: var(--ef-st-fail);
  }

  .ef-st.is-fail::before {
    top: 3px;
    bottom: 3px;
    rotate: 35deg;
  }

  .ef-st.is-fail::after {
    content: '';
    top: 3px;
    bottom: 3px;
    rotate: -35deg;
  }

  .ef-st:not(.is-v)::before,
  .ef-st:not(.is-v)::after {
    background: transparent;
    box-shadow: inset 0 0 0 1.2px currentcolor;
  }

  .ef-st.is-cur {
    border-radius: 2px;
    outline: 2px solid var(--ef-paper-ink);
    outline-offset: 2px;
  }

  .ef-seam-count {
    color: var(--ef-paper-ink);
    font-family: var(--ef-font-display);
    font-size: 18px;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    text-align: right;
    white-space: nowrap;
  }

  .ef-seam-count-word {
    color: var(--ef-paper-ink-2);
    font-family: var(--vp-font-family-base);
    font-size: 14px;
    font-weight: 500;
  }

  .ef-seams-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 28px;
    margin-top: 18px;
    padding-top: 14px;
    border-top: 1.5px dashed var(--ef-paper-rule);
  }

  .ef-seams-key {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .ef-seams-key-item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    color: var(--ef-paper-ink-2);
    font-size: 14.5px;
  }

  .ef-seams-key-item .ef-st {
    width: 10px;
    height: 18px;
  }

  .ef-seams-readout {
    min-height: 1.6em;
    max-width: none;
    margin: 0;
    color: var(--ef-paper-ink);
    font-size: 15px;
    line-height: 1.5;
  }

  .ef-seams-readout-text {
    margin-right: 10px;
    font-family: var(--vp-font-family-mono);
    font-size: 14px;
  }

  .ef-seams-readout-link,
  .ef-fitted-empty-link {
    color: var(--ef-paper-ink);
    font-weight: 600;
    text-decoration: underline;
    text-decoration-color: var(--ef-thread-line);
    text-decoration-thickness: 2px;
    text-underline-offset: 4px;
  }

  @media (hover: hover) and (pointer: fine) {
    .ef-seams-readout-link:hover,
    .ef-fitted-empty-link:hover {
      text-decoration-color: currentcolor;
    }
  }

  /* ---- The packages that fail, as pinned paper tags on the mat. ---- */

  .ef-fitted-tags {
    margin-top: 48px;
  }

  .ef-fitted-tags-title {
    color: var(--ef-on-mat);
  }

  .ef-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 10px;
    margin: 18px 0 0;
    padding: 0;
    list-style: none;
  }

  .ef-tag {
    position: relative;
    margin: 0;
    padding: 7px 12px 7px 25px;
    background: var(--ef-tissue);
    clip-path: polygon(9px 0, 100% 0, 100% 100%, 9px 100%, 0 calc(100% - 9px), 0 9px);
    filter: drop-shadow(0 2px 2px rgb(5 30 18 / 0.35));
    rotate: var(--ef-turn, 0deg);
  }

  .ef-tag:nth-child(3n) {
    --ef-turn: -1.2deg;
  }

  .ef-tag:nth-child(4n + 1) {
    --ef-turn: 0.9deg;
  }

  .ef-tag:nth-child(5n + 2) {
    --ef-turn: -0.5deg;
  }

  /* The red pin through each tag. */
  .ef-tag::before {
    content: '';
    position: absolute;
    top: 50%;
    left: 9px;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--ef-unsupported-pin);
    box-shadow:
      0 0 0 1.5px var(--ef-ink),
      inset -2px -2px 0 rgb(0 0 0 / 0.2);
    translate: 0 -50%;
  }

  .ef-tag code {
    padding: 0;
    background: none;
    color: var(--ef-ink);
    font-family: var(--vp-font-family-mono);
    font-size: 14px;
  }

  .ef-fitted-note {
    max-width: 68ch;
    margin: 18px 0 0;
    color: var(--ef-on-mat-2);
    font-size: 16px;
    line-height: 1.6;
  }

  /* A woven label: ink on tape is 10.19:1. */
  .ef-fitted-link {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    margin-top: 22px;
    padding: 0 18px;
    border: 1.5px solid var(--ef-tape-edge);
    border-radius: 3px;
    background: var(--ef-tape);
    box-shadow: 0 3px 0 var(--ef-tape-edge);
    color: var(--ef-ink);
    font-weight: 600;
    text-decoration: none;
    transition:
      translate var(--ef-dur-fast) var(--ef-ease-out),
      box-shadow var(--ef-dur-fast) var(--ef-ease-out),
      scale var(--ef-dur-press) var(--ef-ease-out);
  }

  .ef-fitted-link:focus-visible {
    outline: 2px solid var(--ef-chalk);
    outline-offset: 3px;
  }

  .ef-fitted-link:active {
    scale: 0.97;
  }

  @media (hover: hover) and (pointer: fine) {
    .ef-fitted-link:hover {
      box-shadow: 0 5px 0 var(--ef-tape-edge);
    }
  }

  @media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
    .ef-fitted-link:hover {
      translate: 0 -2px;
    }
  }

  /* A finger slides along a row; a mouse points. */
  .ef-seams-hint-touch {
    display: none;
  }

  @media (pointer: coarse) {
    .ef-seams-hint-fine {
      display: none;
    }

    .ef-seams-hint-touch {
      display: inline;
    }
  }

  /* ---- No results in this build: Tack sleeps by the empty rack. ---- */

  .ef-fitted-empty {
    display: grid;
    grid-template-columns: 150px minmax(0, 1fr);
    gap: 24px;
    align-items: center;
    max-width: 720px;
    padding: 20px 28px 20px 18px;
  }

  .ef-fitted-empty-tack {
    --tk-shadow: #14202b;
  }

  .ef-fitted-empty-text {
    max-width: none;
    margin: 0;
    color: var(--ef-paper-ink);
    font-size: 17px;
    line-height: 1.6;
  }

  .ef-fitted-empty-link {
    display: inline-block;
    margin-top: 6px;
  }

  /* ---- Narrow screens. ---- */

  @media (width < 960px) {
    .ef-bigspool {
      grid-template-columns: minmax(0, 1fr);
      justify-items: start;
      gap: 12px;
    }

    .ef-bigspool-art {
      width: 96px;
    }
  }

  @container (width < 640px) {
    .ef-seam {
      grid-template-columns: minmax(0, 1fr) auto;
      grid-template-areas:
        'name count'
        'stitches stitches';
      gap: 4px 12px;
    }

    .ef-seam-name {
      grid-area: name;
    }

    .ef-seam-count {
      grid-area: count;
      font-size: 16px;
    }

    .ef-seam-stitches {
      --ef-cols: 65;
      grid-area: stitches;
      row-gap: 6px;
      padding: 4px 2px;
    }

    .ef-seams {
      --ef-st-width: 2.6px;
    }

    .ef-st {
      height: 18px;
    }
  }

  @media (width < 640px) {
    .ef-fitted-row {
      gap: 10px;
    }

    .ef-bigspool-art {
      width: 80px;
    }

    .ef-bigspool-name,
    .ef-bigspool-name code {
      font-size: 16px;
    }

    .ef-bigspool-counts {
      gap: 9px;
    }

    .ef-bigspool-count {
      font-size: 14px;
      line-height: 1.3;
    }

    .ef-bigspool-count b {
      display: block;
      font-size: 24px;
    }

    .ef-seams {
      padding: 22px 16px 18px;
    }

    .ef-tags {
      gap: 8px 6px;
      margin-top: 14px;
    }

    .ef-tag {
      padding: 5px 10px 5px 22px;
      clip-path: polygon(7px 0, 100% 0, 100% 100%, 7px 100%, 0 calc(100% - 7px), 0 7px);
    }

    .ef-tag::before {
      left: 8px;
      width: 8px;
      height: 8px;
    }

    .ef-tag code {
      font-size: 12.5px;
    }

    .ef-fitted-tags {
      margin-top: 36px;
    }

    .ef-fitted-empty {
      grid-template-columns: minmax(0, 1fr);
      justify-items: center;
      padding: 18px 18px 22px;
      text-align: center;
    }

    .ef-fitted-empty-tack {
      width: 150px;
    }
  }
</style>
