<script setup lang="ts">
  import { computed, onBeforeUnmount, ref, useId } from 'vue';

  import { runtimeLogos } from '../../logos.ts';
  import { CHECK_SAMPLE } from './checkSample.ts';
  import Tack from './tack/Tack.vue';

  import '../widgets.css';

  type Target = keyof typeof CHECK_SAMPLE;

  // The import chains of the sample project. `api` is the index of the API in `fails` of the sample.
  const CHAINS = [
    { name: 'hono', api: undefined, label: undefined },
    { name: 'chokidar', api: 0, label: 'node:fs.watch' },
    { name: 'cross-spawn', api: 1, label: 'node:child_process.spawn' },
  ] as const;

  // How long Tack measures after a pick. The pins land in this time; the whole run stays under 600 ms.
  const RUN_MS = 420;

  const id = useId();
  const targets = runtimeLogos.filter(logo => logo.target in CHECK_SAMPLE);
  const target = ref<Target>('workerd');
  const sample = computed(() => CHECK_SAMPLE[target.value]);
  const running = ref(false);
  // Each pick gets a new key, so the chain and the slip mount again and their animations run again.
  const run = ref(0);
  let timer: ReturnType<typeof setTimeout> | undefined;

  function fails(api: 0 | 1 | undefined): boolean {
    return api !== undefined && sample.value.fails[api];
  }

  function result(): string {
    const { clean, summary } = sample.value;
    return `${target.value}: ${clean === null ? '' : `${clean} `}${summary}.`;
  }

  // The live region changes once per pick, when the run ends, so a screen reader hears the result once.
  const announced = ref(result());

  function pick(next: Target): void {
    target.value = next;
    run.value += 1;
    clearTimeout(timer);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      running.value = false;
      announced.value = result();
      return;
    }
    running.value = true;
    timer = setTimeout(() => {
      running.value = false;
      announced.value = result();
    }, RUN_MS);
  }

  onBeforeUnmount(() => {
    clearTimeout(timer);
  });

  const pose = computed(() => {
    if (running.value) {
      return 'scan';
    }
    return sample.value.clean === null ? 'unsupported' : 'clean';
  });

  // Tack's first three pins are the three rows of the chain. The others stay unset: nothing measured them.
  const pins = computed(() =>
    running.value
      ? []
      : CHAINS.map(chain => (fails(chain.api) ? 'unsupported' : 'fit') as 'unsupported' | 'fit'),
  );

  // Tack's chalk note. The clean wording never claims the code is safe; the slip has the full sentence.
  const verdict = computed(() => {
    if (running.value) {
      return 'Measuring…';
    }
    const { clean, summary } = sample.value;
    return clean === null ? `Measured. ${summary.split(',')[0]}.` : 'Measured. Nothing flagged.';
  });

  // A long line wraps under its own text, not under the margin, as in a terminal with a hanging indent.
  function lineStyle(text: string, index: number): Record<string, number | string> {
    return { '--i': index, '--hang': `${Math.max(text.length - text.trimStart().length, 2)}ch` };
  }

  const lines = computed(() => {
    const { head, findings, hidden, clean, summary } = sample.value;
    const more =
      hidden > 0
        ? [{ text: `${hidden} more ${hidden === 1 ? 'error' : 'errors'} not shown`, kind: 'more' }]
        : [];
    return [
      { text: head[0], kind: 'head' },
      { text: head[1], kind: 'dim' },
      { text: '', kind: 'dim' },
      ...findings.flatMap(finding =>
        finding
          .map((text, at) => ({ text, kind: at === 0 ? 'error' : 'dim' }))
          .concat({ text: '', kind: 'dim' }),
      ),
      ...more,
      ...(clean === null
        ? []
        : [
            { text: clean, kind: 'ok' },
            { text: '', kind: 'dim' },
          ]),
      { text: summary, kind: clean === null ? 'error' : 'ok' },
    ];
  });
</script>

<template>
  <div
    class="ef-fit"
    :data-target="target"
  >
    <div class="ef-fit-rack">
      <p
        :id="`${id}-pick`"
        class="ef-fit-rack-label"
      >
        Run the check on
      </p>
      <div
        class="ef-fit-spools"
        role="group"
        :aria-labelledby="`${id}-pick`"
      >
        <button
          v-for="runtime in targets"
          :key="runtime.target"
          type="button"
          class="ef-fit-spool"
          :data-target="runtime.target"
          :aria-pressed="runtime.target === target"
          @click="pick(runtime.target as Target)"
        >
          <svg
            class="ef-fit-spool-art"
            viewBox="0 0 56 66"
            aria-hidden="true"
          >
            <ellipse
              class="ef-fit-spool-shadow"
              cx="28"
              cy="63"
              rx="25"
              ry="3"
            />
            <rect
              class="ef-fit-spool-thread"
              x="8"
              y="9"
              width="40"
              height="46"
            />
            <path
              class="ef-fit-spool-wind"
              d="M8 14h40M8 18h40M8 22h40M8 26h40M8 30h40M8 34h40M8 38h40M8 42h40M8 46h40M8 50h40"
            />
            <rect
              class="ef-fit-spool-shine"
              x="12"
              y="9"
              width="5"
              height="46"
            />
            <path
              class="ef-fit-spool-end"
              d="M48 40c5 3 6 10 2 16"
            />
            <rect
              class="ef-fit-spool-flange is-top"
              x="2"
              y="2"
              width="52"
              height="8"
              rx="2"
            />
            <rect
              class="ef-fit-spool-flange"
              x="2"
              y="54"
              width="52"
              height="8"
              rx="2"
            />
            <circle
              class="ef-fit-spool-disc"
              cx="28"
              cy="32"
              r="11"
            />
            <path
              class="ef-fit-spool-logo"
              :d="runtime.path"
              transform="translate(21 25) scale(0.5833)"
            />
          </svg>
          <span class="ef-fit-spool-name">{{ runtime.target }}</span>
          <span class="ef-visually-hidden">, {{ runtime.name }}</span>
        </button>
      </div>
    </div>

    <div class="ef-fit-board">
      <div class="ef-fit-sheet ef-w-paper ef-w-crosses">
        <div class="ef-fit-layout">
          <p class="ef-fit-entry">
            <code class="ef-fit-entry-file">src/index.ts</code>
            <span class="ef-fit-entry-role">entry</span>
          </p>

          <ol
            :key="run"
            class="ef-fit-chain"
            :class="{ 'is-run': run > 0 }"
          >
            <li
              v-for="(chain, row) in CHAINS"
              :key="chain.name"
              class="ef-fit-row"
              :class="[
                fails(chain.api) ? 'is-fail' : 'is-ok',
                { 'has-api': chain.label !== undefined },
              ]"
              :style="{ '--row': row }"
            >
              <span class="ef-fit-swatch">
                <code class="ef-fit-swatch-name">{{ chain.name }}</code>
              </span>
              <span
                class="ef-fit-thread"
                aria-hidden="true"
              />
              <span
                v-if="chain.label !== undefined"
                class="ef-fit-api"
              >
                <span class="ef-visually-hidden">reaches</span>
                <svg
                  v-if="fails(chain.api)"
                  class="ef-fit-cross"
                  viewBox="0 0 100 40"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    class="ef-fit-cross-stroke"
                    d="M4 5 96 35"
                    pathLength="1"
                  />
                  <path
                    class="ef-fit-cross-stroke is-second"
                    d="M96 5 4 35"
                    pathLength="1"
                  />
                </svg>
                <code class="ef-fit-api-name">{{ chain.label }}</code>
              </span>
              <span class="ef-fit-verdict">
                <svg
                  class="ef-w-pin ef-fit-pin"
                  :class="fails(chain.api) ? 'is-unsupported' : 'is-fit'"
                  viewBox="0 0 20 20"
                  width="20"
                  height="20"
                  aria-hidden="true"
                >
                  <path
                    class="ef-w-pin-shaft"
                    d="M3 18 11.5 8.5"
                  />
                  <circle
                    class="ef-w-pin-head"
                    cx="13"
                    cy="7"
                    r="5.5"
                  />
                  <circle
                    class="ef-w-pin-shine"
                    cx="11.2"
                    cy="5.2"
                    r="1.5"
                  />
                </svg>
                <span class="ef-fit-verdict-text">{{
                  fails(chain.api) ? 'does not run' : 'no finding'
                }}</span>
              </span>
            </li>
          </ol>

          <div
            class="ef-fit-tack"
            :data-pose="pose"
          >
            <p
              class="ef-fit-chalk"
              aria-hidden="true"
            >
              {{ verdict }}
            </p>
            <div class="ef-fit-tack-figure">
              <Tack
                :pose="pose"
                :pins="pins"
              />
            </div>
          </div>
        </div>
        <p
          class="ef-visually-hidden"
          aria-live="polite"
        >
          {{ announced }}
        </p>
      </div>

      <figure class="ef-fit-slip">
        <svg
          class="ef-w-pin ef-fit-slip-pin is-fit"
          viewBox="0 0 20 20"
          width="22"
          height="22"
          aria-hidden="true"
        >
          <path
            class="ef-w-pin-shaft"
            d="M3 18 11.5 8.5"
          />
          <circle
            class="ef-w-pin-head"
            cx="13"
            cy="7"
            r="5.5"
          />
          <circle
            class="ef-w-pin-shine"
            cx="11.2"
            cy="5.2"
            r="1.5"
          />
        </svg>
        <div class="ef-fit-slip-head">
          <span class="ef-fit-slip-title">Fitting notes</span>
          <code class="ef-fit-slip-command">edgefit check --target {{ target }}</code>
        </div>
        <pre
          :key="run"
          class="ef-fit-out"
          :class="{ 'is-run': run > 0 }"
          tabindex="0"
          role="region"
          :aria-label="`Sample output of edgefit check for ${target}`"
        ><code class="ef-fit-out-code"><span
          v-for="(line, index) in lines"
          :key="index"
          class="ef-fit-line"
          :class="`is-${line.kind}`"
          :style="lineStyle(line.text, index)"
        >{{ line.text || ' ' }}</span></code></pre>
        <figcaption class="ef-fit-caption">
          This is a sample. It is real <code>edgefit check</code> output for a small project that
          imports hono, chokidar and cross-spawn. The sample shows only some of the lines. Other
          findings and the data, settings, note, fix and link lines are not shown.
        </figcaption>
      </figure>
    </div>
  </div>
</template>

<style scoped>
  .ef-fit {
    --ef-swatch: 128px;
    margin: 0;
    color: var(--ef-on-mat);
  }

  /* ---- The rack: one spool of thread per target. ---- */

  .ef-fit-rack {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 6px 28px;
  }

  .ef-fit-rack-label {
    margin: 0 0 30px;
    color: var(--ef-on-mat-2);
    font-size: 16px;
    font-weight: 500;
    line-height: 1.4;
  }

  .ef-fit-spools {
    position: relative;
    display: flex;
    gap: 6px;
    padding: 0 6px;
  }

  /* The shelf the spools stand on. */
  .ef-fit-spools::before {
    content: '';
    position: absolute;
    top: 72px;
    right: 0;
    left: 0;
    height: 7px;
    border: 1.5px solid var(--ef-ink);
    border-radius: 2px;
    background: #b88d58;
    box-shadow: 0 6px 10px -4px rgb(5 30 18 / 0.5);
  }

  .ef-fit-spool {
    position: relative;
    display: grid;
    justify-items: center;
    gap: 14px;
    min-width: 76px;
    min-height: 44px;
    padding: 6px 8px 8px;
    border-radius: var(--ef-radius-control);
    color: var(--ef-on-mat);
    cursor: pointer;
    transition:
      background-color var(--ef-dur-fast) var(--ef-ease-out),
      scale var(--ef-dur-press) var(--ef-ease-out);
  }

  .ef-fit-spool:active {
    scale: 0.97;
  }

  .ef-fit-spool:focus-visible {
    outline: 2px solid var(--ef-tape);
    outline-offset: 2px;
  }

  .ef-fit-spool-art {
    display: block;
    width: 52px;
    height: 61px;
    overflow: visible;
    transform-origin: 50% 100%;
    transition: transform var(--ef-dur) var(--ef-ease-out);
  }

  .ef-fit-spool-shadow {
    fill: #0b3322;
    opacity: 0.35;
  }

  .ef-fit-spool-thread {
    fill: var(--target);
    stroke: var(--ef-ink);
    stroke-width: 2;
  }

  .ef-fit-spool-wind {
    stroke: #000000;
    stroke-opacity: 0.2;
    stroke-width: 1.1;
  }

  .ef-fit-spool-shine {
    fill: #ffffff;
    opacity: 0.22;
  }

  .ef-fit-spool-end {
    fill: none;
    stroke: var(--target);
    stroke-linecap: round;
    stroke-width: 2;
  }

  .ef-fit-spool-flange {
    fill: #c49a62;
    stroke: var(--ef-ink);
    stroke-width: 2;
  }

  .ef-fit-spool-flange.is-top {
    fill: #d8b27e;
  }

  .ef-fit-spool-disc {
    fill: var(--ef-tissue);
    stroke: var(--ef-ink);
    stroke-width: 1.5;
  }

  .ef-fit-spool-logo {
    fill: var(--ef-ink);
  }

  .ef-fit-spool-name {
    padding: 3px 8px 4px;
    border-radius: 3px;
    font-family: var(--vp-font-family-mono);
    font-size: 14px;
    line-height: 1.3;
    transition:
      background-color var(--ef-dur-fast) var(--ef-ease-out),
      color var(--ef-dur-fast) var(--ef-ease-out);
  }

  /* The chosen spool is lifted off the shelf and its label is taped. */
  .ef-fit-spool[aria-pressed='true'] .ef-fit-spool-art {
    transform: translateY(-7px);
  }

  .ef-fit-spool[aria-pressed='true'] .ef-fit-spool-name {
    background: var(--ef-tape);
    color: var(--ef-ink);
  }

  @media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
    .ef-fit-spool:hover .ef-fit-spool-art {
      transform: translateY(-4px) rotate(-4deg);
    }

    .ef-fit-spool[aria-pressed='true']:hover .ef-fit-spool-art {
      transform: translateY(-7px) rotate(-2deg);
    }
  }

  /* ---- The board: the pattern sheet with the chain, and the slip with the output. ---- */

  .ef-fit-board {
    display: grid;
    grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
    gap: 28px;
    align-items: stretch;
    margin-top: 22px;
  }

  .ef-fit-sheet {
    container-type: inline-size;
    padding: 30px 28px 26px;
    rotate: -0.35deg;
  }

  .ef-fit-layout {
    display: grid;
    grid-template:
      'entry tack' auto
      'chain tack' 1fr / minmax(0, 1fr) 164px;
    column-gap: 8px;
    height: 100%;
  }

  .ef-fit-entry {
    grid-area: entry;
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: baseline;
    gap: 10px;
    justify-self: start;
    margin: 0;
    padding: 9px 16px 10px 30px;
    background: var(--ef-paper-2);
    clip-path: polygon(12px 0, 100% 0, 100% 100%, 12px 100%, 0 calc(100% - 12px), 0 12px);
    filter: drop-shadow(0 2px 3px rgb(20 32 43 / 0.22));
    line-height: 1.3;
  }

  /* The eyelet of the tag. */
  .ef-fit-entry::before {
    content: '';
    position: absolute;
    top: 50%;
    left: 11px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ef-paper);
    box-shadow: inset 0 1px 2px rgb(0 0 0 / 0.35);
    translate: 0 -50%;
  }

  .ef-fit-entry-file {
    padding: 0;
    background: none;
    color: var(--ef-paper-ink);
    font-family: var(--vp-font-family-mono);
    font-size: 16px;
  }

  .ef-fit-entry-role {
    color: var(--ef-paper-ink-2);
    font-size: 14px;
    font-weight: 500;
  }

  /* The tape runs from the entry down to each package. */
  .ef-fit-chain {
    grid-area: chain;
    margin: 0;
    padding: 14px 0 0 0;
    list-style: none;
  }

  .ef-fit-row {
    --ef-tape-x: 14px;
    position: relative;
    display: grid;
    grid-template:
      'swatch thread api' 44px
      '. . verdict' auto / var(--ef-swatch) 26px minmax(0, 1fr);
    align-items: center;
    margin: 0;
    padding: 0 0 22px 46px;
  }

  .ef-fit-row:not(.has-api) {
    grid-template-areas: 'swatch thread verdict';
  }

  .ef-fit-row:last-child {
    padding-bottom: 0;
  }

  .ef-fit-row::before,
  .ef-fit-row::after {
    content: '';
    position: absolute;
    background-color: var(--ef-tape);
    background-repeat: no-repeat;
  }

  /* The spine of the tape, with its ticks along both edges. */
  .ef-fit-row::before {
    top: -14px;
    bottom: 0;
    left: var(--ef-tape-x);
    width: 18px;
    border-inline: 1.5px solid var(--ef-tape-edge);
    background-image:
      repeating-linear-gradient(var(--ef-ink) 0 1px, transparent 1px 5px),
      repeating-linear-gradient(var(--ef-ink) 0 1px, transparent 1px 5px);
    background-position:
      left top,
      right top;
    background-size: 5px 100%;
  }

  .ef-fit-row:last-child::before {
    bottom: auto;
    height: 50px;
  }

  /* The branch to the package. */
  .ef-fit-row::after {
    top: 17px;
    left: calc(var(--ef-tape-x) + 16px);
    width: 18px;
    height: 10px;
    border-block: 1.5px solid var(--ef-tape-edge);
    background-image: repeating-linear-gradient(90deg, var(--ef-ink) 0 1px, transparent 1px 5px);
    background-size: 100% 3px;
  }

  /* A swatch of fabric with pinked edges. Chalk on --ef-fabric is 6.9:1. */
  .ef-fit-swatch {
    grid-area: swatch;
    position: relative;
    z-index: 1;
    display: grid;
    place-items: center;
    height: 44px;
    padding: 0 14px;
    background-color: var(--ef-fabric);
    background-image: repeating-linear-gradient(
      45deg,
      rgb(255 255 255 / 0.05) 0 2px,
      transparent 2px 5px
    );
    mask:
      conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) 50% / 10px 100%,
      conic-gradient(from 135deg at top, #0000, #000 1deg 89deg, #0000 90deg) 50% / 10px 100%;
    mask-composite: intersect;
  }

  .ef-fit-row:nth-child(2) .ef-fit-swatch {
    background-image: repeating-linear-gradient(
      -45deg,
      rgb(255 255 255 / 0.05) 0 3px,
      transparent 3px 6px
    );
  }

  .ef-fit-row:nth-child(3) .ef-fit-swatch {
    background-image:
      repeating-linear-gradient(90deg, rgb(255 255 255 / 0.05) 0 1px, transparent 1px 4px),
      repeating-linear-gradient(rgb(0 0 0 / 0.08) 0 1px, transparent 1px 4px);
  }

  .ef-fit-swatch-name {
    padding: 0;
    background: none;
    color: var(--ef-chalk);
    font-family: var(--vp-font-family-mono);
    font-size: 15px;
    white-space: nowrap;
  }

  /* The thread of the chosen runtime, from the package to what it reaches. */
  .ef-fit-thread {
    grid-area: thread;
    height: 2px;
    margin: 0 4px;
    background: repeating-linear-gradient(90deg, var(--target) 0 7px, transparent 7px 11px);
  }

  .ef-fit-api {
    grid-area: api;
    position: relative;
    justify-self: start;
    padding: 8px 12px;
    border: 1.5px solid var(--ef-paper-rule);
    border-radius: 3px;
    background: var(--ef-paper-2);
    line-height: 1.3;
    transition: border-color var(--ef-dur) var(--ef-ease-out);
  }

  .ef-fit-api-name {
    position: relative;
    z-index: 1;
    padding: 0 2px;
    border-radius: 2px;
    background: var(--ef-paper-2);
    color: var(--ef-paper-ink);
    font-family: var(--vp-font-family-mono);
    font-size: 14.5px;
    white-space: nowrap;
  }

  .ef-fit-row.is-fail .ef-fit-api {
    border-color: var(--ef-status-unsupported);
  }

  /* The chalk cross over an API that does not run. */
  .ef-fit-cross {
    position: absolute;
    inset: -6px -8px;
    width: calc(100% + 16px);
    height: calc(100% + 12px);
    overflow: visible;
  }

  .ef-fit-cross-stroke {
    fill: none;
    stroke: var(--ef-status-unsupported);
    stroke-linecap: round;
    stroke-width: 3.5px;
    vector-effect: non-scaling-stroke;
    opacity: 0.6;
  }

  .ef-fit-verdict {
    grid-area: verdict;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    margin-top: 0;
    font-size: 15.5px;
    font-weight: 600;
    line-height: 1.3;
  }

  .ef-fit-row.has-api .ef-fit-verdict {
    margin-top: 8px;
    padding-left: 4px;
  }

  .ef-fit-row.is-ok .ef-fit-verdict-text {
    color: var(--ef-status-fit);
  }

  .ef-fit-row.is-fail .ef-fit-verdict-text {
    color: var(--ef-status-unsupported);
  }

  /* ---- Tack and the chalk note. ---- */

  .ef-fit-tack {
    grid-area: tack;
    display: grid;
    grid-template-areas:
      'chalk'
      'figure';
    align-content: end;
    justify-items: center;
    gap: 2px;
  }

  .ef-fit-tack-figure {
    --tk-shadow: #14202b;
    grid-area: figure;
    width: 172px;
    margin: 0 -12px -10px 0;
  }

  .ef-fit-chalk {
    grid-area: chalk;
    min-height: 2.5em;
    margin: 0;
    color: var(--ef-paper-ink);
    font-family: var(--ef-font-chalk);
    font-size: 19px;
    font-weight: 700;
    line-height: 1.25;
    text-align: center;
    text-wrap: balance;
  }

  /* ---- The fitting slip: real output, held by one pin. ---- */

  .ef-fit-slip {
    --ef-focus: var(--ef-focus-on-paper);
    position: relative;
    display: flex;
    flex-direction: column;
    margin: 10px 0 12px;
    padding: 24px 22px 20px;
    background: var(--ef-paper);
    box-shadow: var(--ef-shadow-paper);
    color: var(--ef-paper-ink);
  }

  /* The torn perforation at the top and the pinked edge at the bottom. */
  .ef-fit-slip::before,
  .ef-fit-slip::after {
    content: '';
    position: absolute;
    right: 0;
    left: 0;
    pointer-events: none;
  }

  .ef-fit-slip::before {
    top: -6px;
    height: 7px;
    background: radial-gradient(circle at 6px 7px, transparent 3.5px, var(--ef-paper) 4px) 0 0 /
      12px 7px repeat-x;
  }

  .ef-fit-slip::after {
    bottom: -9px;
    height: 10px;
    background:
      linear-gradient(135deg, var(--ef-paper) 50%, transparent 50%) 0 0 / 12px 10px repeat-x,
      linear-gradient(225deg, var(--ef-paper) 50%, transparent 50%) 0 0 / 12px 10px repeat-x;
  }

  .ef-fit-slip-pin {
    position: absolute;
    top: -12px;
    left: 50%;
    translate: -50% 0;
  }

  .ef-fit-slip-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 4px 16px;
    padding-bottom: 10px;
    border-bottom: 1.5px dashed var(--ef-paper-rule);
  }

  .ef-fit-slip-title {
    font-family: var(--ef-font-chalk);
    font-size: 22px;
    font-weight: 700;
    line-height: 1.2;
  }

  .ef-fit-slip-command {
    padding: 0;
    background: none;
    color: var(--ef-paper-ink-2);
    font-family: var(--vp-font-family-mono);
    font-size: 13px;
  }

  .ef-fit-out {
    flex: 1 1 0;
    min-height: 19em;
    margin: 12px 0 0;
    padding: 2px 2px 8px;
    overflow: auto;
    border-radius: 2px;
    background: transparent;
    color: var(--ef-paper-ink);
    font-family: var(--vp-font-family-mono);
    font-size: 12.5px;
    line-height: 1.6;
    white-space: pre-wrap;
    overscroll-behavior: contain;
  }

  .ef-fit-out:focus-visible {
    outline: 2px solid var(--ef-focus);
    outline-offset: 4px;
  }

  .ef-fit-out-code {
    display: block;
    padding: 0;
    background: none;
    color: inherit;
    font: inherit;
  }

  .ef-fit-line {
    display: block;
    padding-left: var(--hang);
    text-indent: calc(var(--hang) * -1);
    color: var(--ef-paper-ink-2);
    overflow-wrap: anywhere;
  }

  .ef-fit-line.is-head {
    color: var(--ef-paper-ink);
  }

  .ef-fit-line.is-error {
    color: var(--ef-status-unsupported);
  }

  .ef-fit-line.is-ok {
    color: var(--ef-status-fit);
  }

  /* A note of the widget, not a line of the CLI: it counts the findings the sample leaves out. */
  .ef-fit-line.is-more {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-left: 7ch;
    text-indent: 0;
    font-family: var(--vp-font-family-base);
    font-size: 14px;
    font-weight: 500;
  }

  .ef-fit-line.is-more::before {
    content: '';
    width: 22px;
    border-top: 1.5px dashed currentcolor;
  }

  .ef-fit-caption {
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1.5px dashed var(--ef-paper-rule);
    color: var(--ef-paper-ink-2);
    font-size: 14.5px;
    line-height: 1.55;
  }

  .ef-fit-caption code {
    padding: 0;
    background: none;
    color: var(--ef-paper-ink);
    font-family: var(--vp-font-family-mono);
    font-size: 0.92em;
  }

  /* ---- The run: the pins land one by one, then the slip is written. About 540 ms in all. ---- */

  @media (prefers-reduced-motion: no-preference) {
    .ef-fit-chain.is-run .ef-fit-pin {
      animation: ef-fit-pin 240ms var(--ef-ease-out) calc(var(--row) * 80ms + 100ms) both;
    }

    .ef-fit-chain.is-run .ef-fit-verdict-text {
      animation: ef-fit-fade 200ms var(--ef-ease-out) calc(var(--row) * 80ms + 160ms) both;
    }

    .ef-fit-chain.is-run .ef-fit-cross-stroke {
      stroke-dasharray: 1;
      animation: ef-fit-draw 180ms var(--ef-ease-out) calc(var(--row) * 80ms + 120ms) both;
    }

    .ef-fit-chain.is-run .ef-fit-cross-stroke.is-second {
      animation-delay: calc(var(--row) * 80ms + 220ms);
    }

    .ef-fit-out.is-run .ef-fit-line {
      animation: ef-fit-print 180ms var(--ef-ease-out) calc(min(var(--i) * 22ms, 330ms) + 40ms) both;
    }

    .ef-fit-chalk {
      transition: opacity var(--ef-dur-fast) var(--ef-ease-out);
    }

    .ef-fit-tack[data-pose='scan'] .ef-fit-chalk {
      opacity: 0.7;
    }
  }

  @keyframes ef-fit-pin {
    from {
      opacity: 0;
      transform: translate(6px, -9px) rotate(14deg);
    }
  }

  @keyframes ef-fit-fade {
    from {
      opacity: 0;
    }
  }

  @keyframes ef-fit-draw {
    from {
      stroke-dashoffset: 1;
    }

    to {
      stroke-dashoffset: 0;
    }
  }

  @keyframes ef-fit-print {
    from {
      opacity: 0;
      transform: translateX(-4px);
    }
  }

  /* ---- Narrow boards: the sheet and the slip stack; the chain rows stack inside the sheet. ---- */

  @media (width < 960px) {
    .ef-fit-board {
      grid-template-columns: minmax(0, 1fr);
      gap: 34px;
    }

    .ef-fit-out {
      flex: none;
      height: 21em;
      min-height: 0;
    }
  }

  @container (width < 600px) {
    .ef-fit-layout {
      grid-template:
        'entry' auto
        'chain' auto
        'tack' auto / minmax(0, 1fr);
    }

    .ef-fit-tack {
      grid-template-areas: 'figure chalk';
      grid-template-columns: 112px minmax(0, 1fr);
      align-items: center;
      justify-items: start;
      gap: 12px;
      margin-top: 22px;
      padding-top: 14px;
      border-top: 1.5px dashed var(--ef-paper-rule);
    }

    .ef-fit-tack-figure {
      width: 112px;
      margin: 0 0 -6px -6px;
    }

    .ef-fit-chalk {
      min-height: 0;
      text-align: left;
    }
  }

  @container (width < 440px) {
    .ef-fit-row {
      --ef-tape-x: 10px;
      grid-template:
        'swatch' 44px
        'api' auto
        'verdict' auto / minmax(0, 1fr);
      padding-left: 40px;
    }

    .ef-fit-row:not(.has-api) {
      grid-template-areas:
        'swatch'
        'verdict';
    }

    .ef-fit-row::after {
      left: calc(var(--ef-tape-x) + 16px);
      width: 18px;
    }

    .ef-fit-swatch {
      justify-self: start;
      min-width: 124px;
    }

    .ef-fit-thread {
      display: none;
    }

    .ef-fit-api,
    .ef-fit-verdict {
      margin-left: 26px;
    }

    .ef-fit-api {
      margin-top: 12px;
    }

    /* On a phone the thread drops from the swatch to what it reaches. */
    .ef-fit-api::before {
      content: '';
      position: absolute;
      top: -14px;
      left: -18px;
      width: 14px;
      height: calc(50% + 14px);
      border-bottom: 2px dashed var(--target);
      border-left: 2px dashed var(--target);
      border-bottom-left-radius: 6px;
    }

    .ef-fit-api-name {
      font-size: 13.5px;
      white-space: normal;
      overflow-wrap: anywhere;
    }

    .ef-fit-row:not(.has-api) .ef-fit-verdict {
      margin-top: 8px;
    }
  }

  /* A small phone: the longest API name still fits on one line. */
  @container (width < 330px) {
    .ef-fit-api-name {
      font-size: 12.5px;
    }
  }

  @media (width < 640px) {
    .ef-fit-rack {
      display: block;
    }

    .ef-fit-rack-label {
      margin-bottom: 12px;
    }

    .ef-fit-spools {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 2px;
      padding: 0;
    }

    .ef-fit-spools::before {
      top: 62px;
    }

    .ef-fit-spool {
      align-content: start;
      gap: 12px;
      min-width: 0;
      padding: 6px 2px 8px;
    }

    .ef-fit-spool-art {
      width: 44px;
      height: 52px;
    }

    .ef-fit-spool-name {
      padding: 2px 4px 3px;
      font-size: 12.5px;
      text-align: center;
    }

    .ef-fit-sheet {
      padding: 22px 16px 20px;
      rotate: none;
    }

    .ef-fit-slip {
      padding: 22px 16px 18px;
    }
  }
</style>
