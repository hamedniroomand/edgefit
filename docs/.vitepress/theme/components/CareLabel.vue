<script setup lang="ts">
  import { withBase } from 'vitepress';
  import { onBeforeUnmount, ref } from 'vue';

  import '../widgets.css';

  const LINE = 'uses: hamedniroomand/edgefit@v0';

  // Facts from reference/cli.md (exit codes) and reference/action.md (fail-on).
  const CODES = [
    { code: 0, shape: 'circle', text: 'No error-level findings' },
    { code: 1, shape: 'square', text: 'Error-level findings' },
    {
      code: 2,
      shape: 'triangle',
      text: 'Invalid arguments or config, a project that could not be resolved, or a target that could not be checked while others were',
    },
  ] as const;

  const line = ref<HTMLElement>();
  const state = ref<'idle' | 'copied' | 'failed'>('idle');
  let timer: ReturnType<typeof setTimeout> | undefined;

  // Without clipboard access, the line is selected so a key press can copy it.
  function selectLine(): void {
    const selection = getSelection();
    if (line.value === undefined || selection === null) {
      return;
    }
    const range = document.createRange();
    range.selectNodeContents(line.value);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  async function copy(): Promise<void> {
    clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(LINE);
      state.value = 'copied';
    } catch {
      selectLine();
      state.value = 'failed';
    }
    timer = setTimeout(() => {
      state.value = 'idle';
    }, 1600);
  }

  onBeforeUnmount(() => {
    clearTimeout(timer);
  });
</script>

<template>
  <figure class="ef-care">
    <div class="ef-care-ribbon">
      <span
        class="ef-care-seam"
        aria-hidden="true"
      />
      <div class="ef-care-body">
        <div class="ef-care-uses">
          <code
            ref="line"
            class="ef-care-line"
            >{{ LINE }}</code
          >
          <button
            type="button"
            class="ef-care-copy"
            :class="{ 'is-copied': state === 'copied' }"
            aria-label="Copy the action line"
            @click="copy"
          >
            <svg
              class="ef-care-copy-icon"
              viewBox="0 0 16 16"
              aria-hidden="true"
            >
              <path
                v-if="state === 'copied'"
                d="m3 8.5 3.2 3.2L13 4.8"
              />
              <template v-else>
                <rect
                  x="5"
                  y="5"
                  width="8.5"
                  height="8.5"
                  rx="1.5"
                />
                <path d="M3 10.5V3.8C3 3.4 3.4 3 3.8 3h6.7" />
              </template>
            </svg>
            {{ state === 'copied' ? 'Copied' : 'Copy' }}
          </button>
          <span
            class="ef-visually-hidden"
            aria-live="polite"
            >{{
              state === 'copied'
                ? 'Copied'
                : state === 'failed'
                  ? 'Could not copy. The line is selected.'
                  : ''
            }}</span
          >
        </div>

        <h3 class="ef-care-title">Exit codes</h3>
        <ul class="ef-care-codes">
          <li
            v-for="item in CODES"
            :key="item.code"
            class="ef-care-code"
          >
            <svg
              class="ef-care-symbol"
              viewBox="0 0 44 44"
              aria-hidden="true"
            >
              <circle
                v-if="item.shape === 'circle'"
                cx="22"
                cy="22"
                r="17"
              />
              <rect
                v-else-if="item.shape === 'square'"
                x="5"
                y="5"
                width="34"
                height="34"
              />
              <path
                v-else
                d="M22 4 40 38H4Z"
              />
              <text
                x="22"
                :y="item.shape === 'triangle' ? 33 : 29"
              >
                {{ item.code }}
              </text>
            </svg>
            <p class="ef-care-text">
              <span class="ef-visually-hidden">Exit code {{ item.code }}: </span>{{ item.text }}
            </p>
          </li>
        </ul>

        <p class="ef-care-note">
          Warnings never fail the run. In the action, <code>fail-on</code> picks which errors fail
          the job: <code>new-errors</code> (the default), <code>errors</code> or <code>never</code>.
          <a
            class="ef-care-link"
            :href="withBase('/reference/action')"
            >Every input</a
          >
        </p>
      </div>
    </div>
    <figcaption class="ef-visually-hidden">
      The GitHub Action line and the exit codes, printed like a care label.
    </figcaption>
  </figure>
</template>

<style scoped>
  /* The shadow is a filter here, so it follows the pinked end of the label. */
  .ef-care {
    max-width: 820px;
    margin: 0;
    padding: 8px 0 12px;
    filter: drop-shadow(0 1px 1px rgb(20 32 43 / 0.12)) drop-shadow(0 8px 10px rgb(20 32 43 / 0.2));
  }

  :global(.dark .ef-care) {
    filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.35)) drop-shadow(0 10px 12px rgb(0 0 0 / 0.45));
  }

  /* A woven label: fine warp and weft, a hem stitched along each long edge. */
  .ef-care-ribbon {
    --ef-focus: var(--ef-focus-on-paper);
    --ef-weave: rgb(20 32 43 / 0.045);
    position: relative;
    display: grid;
    grid-template-columns: 40px minmax(0, 1fr);
    border-radius: 2px;
    background-color: var(--ef-paper);
    background-image:
      repeating-linear-gradient(var(--ef-weave) 0 1px, transparent 1px 3px),
      repeating-linear-gradient(90deg, var(--ef-weave) 0 1px, transparent 1px 4px);
    color: var(--ef-paper-ink);
    rotate: -0.8deg;
    /* The free end is cut with pinking shears: teeth 12px apart, 6px deep. */
    mask: conic-gradient(from -135deg at right, #0000, #000 1deg 89deg, #0000 90deg) 50% / 100% 12px;
  }

  :global(.dark .ef-care-ribbon) {
    --ef-weave: rgb(232 238 233 / 0.04);
  }

  .ef-care-ribbon::before,
  .ef-care-ribbon::after {
    content: '';
    position: absolute;
    right: 14px;
    left: 54px;
    border-top: 1.5px dashed var(--ef-paper-rule);
    pointer-events: none;
  }

  .ef-care-ribbon::before {
    top: 9px;
  }

  .ef-care-ribbon::after {
    bottom: 9px;
  }

  /* The end of the label is folded and sewn into a seam of the garment. */
  .ef-care-seam {
    position: relative;
    border-radius: 2px 0 0 2px;
    background-color: var(--ef-fabric);
    background-image: repeating-linear-gradient(
      -45deg,
      rgb(255 255 255 / 0.07) 0 2px,
      transparent 2px 5px
    );
    box-shadow: inset -6px 0 8px -6px rgb(0 0 0 / 0.45);
  }

  .ef-care-seam::after {
    content: '';
    position: absolute;
    top: 6px;
    bottom: 6px;
    left: 50%;
    border-left: 2px dashed var(--ef-chalk-2);
    opacity: 0.85;
  }

  .ef-care-body {
    padding: 30px 34px 28px 30px;
  }

  .ef-care-uses {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 12px;
  }

  .ef-care-line {
    padding: 9px 12px;
    border-radius: 3px;
    background: var(--ef-paper-2);
    color: var(--ef-paper-ink);
    font-family: var(--vp-font-family-mono);
    font-size: 16px;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }

  .ef-care-copy {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 92px;
    min-height: 44px;
    padding: 0 14px;
    border: 1.5px solid var(--ef-paper-rule);
    border-radius: var(--ef-radius-control);
    background: var(--ef-paper);
    color: var(--ef-paper-ink);
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color var(--ef-dur-fast) var(--ef-ease-out),
      border-color var(--ef-dur-fast) var(--ef-ease-out),
      color var(--ef-dur-fast) var(--ef-ease-out),
      scale var(--ef-dur-press) var(--ef-ease-out);
  }

  .ef-care-copy:active {
    scale: 0.97;
  }

  .ef-care-copy:focus-visible {
    outline: 2px solid var(--ef-focus);
    outline-offset: 2px;
  }

  /* Chalk on the fit green is 5.08:1. */
  .ef-care-copy.is-copied {
    border-color: var(--ef-fit);
    background: var(--ef-fit);
    color: var(--ef-chalk);
  }

  .ef-care-copy-icon {
    width: 16px;
    height: 16px;
    fill: none;
    stroke: currentcolor;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-width: 1.6;
  }

  .ef-care-copy.is-copied .ef-care-copy-icon {
    stroke-width: 2.2;
  }

  @media (hover: hover) and (pointer: fine) {
    .ef-care-copy:not(.is-copied):hover {
      border-color: var(--ef-paper-ink-2);
      background: var(--ef-paper-2);
    }
  }

  .ef-care-title {
    margin: 26px 0 0;
    padding: 18px 0 0;
    border-top: 1.5px dashed var(--ef-paper-rule);
    font-family: var(--ef-font-display);
    font-size: 15px;
    font-weight: 750;
    font-stretch: 112%;
    letter-spacing: 0.06em;
    line-height: 1.2;
    text-transform: uppercase;
  }

  .ef-care-codes {
    display: grid;
    grid-template-columns: auto auto minmax(0, 1fr);
    gap: 18px 24px;
    margin: 14px 0 0;
    padding: 0;
    list-style: none;
  }

  .ef-care-code {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr);
    gap: 12px;
    align-items: start;
    margin: 0;
  }

  .ef-care-symbol {
    width: 44px;
    height: 44px;
    overflow: visible;
    fill: none;
    stroke: var(--ef-paper-ink);
    stroke-linejoin: round;
    stroke-width: 2.6;
  }

  .ef-care-symbol text {
    fill: var(--ef-paper-ink);
    stroke: none;
    font-family: var(--ef-font-display);
    font-size: 19px;
    font-weight: 800;
    text-anchor: middle;
  }

  .ef-care-text {
    max-width: none;
    margin: 0;
    padding-top: 10px;
    color: var(--ef-paper-ink);
    font-size: 15.5px;
    line-height: 1.5;
  }

  .ef-care-note {
    max-width: 72ch;
    margin: 22px 0 0;
    color: var(--ef-paper-ink-2);
    font-size: 15px;
    line-height: 1.6;
  }

  .ef-care-note code {
    padding: 1px 4px;
    border-radius: 3px;
    background: var(--ef-paper-2);
    color: var(--ef-paper-ink);
    font-family: var(--vp-font-family-mono);
    font-size: 0.9em;
  }

  .ef-care-link {
    margin-left: 4px;
    color: var(--ef-paper-ink);
    font-weight: 600;
    text-decoration: underline;
    text-decoration-color: var(--ef-thread-line);
    text-decoration-thickness: 2px;
    text-underline-offset: 4px;
  }

  @media (hover: hover) and (pointer: fine) {
    .ef-care-link:hover {
      text-decoration-color: currentcolor;
    }
  }

  @media (width < 820px) {
    .ef-care-codes {
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
    }

    .ef-care-text {
      padding-top: 11px;
    }
  }

  @media (width < 640px) {
    .ef-care-ribbon {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: 30px auto;
      rotate: none;
      mask: conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) 50% / 12px
        100%;
    }

    .ef-care-ribbon::before,
    .ef-care-ribbon::after {
      right: 10px;
      left: 10px;
    }

    .ef-care-ribbon::before {
      top: 39px;
    }

    .ef-care-seam {
      border-radius: 2px 2px 0 0;
      box-shadow: inset 0 -6px 8px -6px rgb(0 0 0 / 0.45);
    }

    .ef-care-seam::after {
      top: 50%;
      right: 6px;
      bottom: auto;
      left: 6px;
      border-top: 2px dashed var(--ef-chalk-2);
      border-left: 0;
    }

    .ef-care-body {
      padding: 26px 18px 26px;
    }

    .ef-care-line {
      font-size: 14px;
    }
  }
</style>
