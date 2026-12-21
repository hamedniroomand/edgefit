<script setup lang="ts">
  import { computed, ref, useId } from 'vue';

  import Tack from './tack/Tack.vue';

  import '../widgets.css';

  type Mark = 'unsupported' | 'mocked' | 'mismatch' | 'web' | 'unknown' | 'guarded' | 'clean';
  type Level = 'error' | 'warning' | 'hidden';
  type Pose = 'idle' | 'scan' | 'clean' | 'unsupported' | 'mocked' | 'mismatch' | 'unknown';

  interface Entry {
    key: Exclude<Mark, 'clean'>;
    label: string;
    name: string;
    text: string;
    level: Level;
  }

  // Facts from guide/findings.md. The name is the mark on the garment; the text is what edgefit means.
  const ENTRIES: readonly Entry[] = [
    {
      key: 'unsupported',
      label: 'unsupported',
      name: 'Red pin and a chalk cross',
      text: 'The API does not exist on the target, or exists but throws when called.',
      level: 'error',
    },
    {
      key: 'mocked',
      label: 'mocked',
      name: 'Basting stitch',
      text: 'Looks sewn, holds nothing. The API is a stub that may do nothing, or a polyfill injected by the build.',
      level: 'error',
    },
    {
      key: 'mismatch',
      label: 'mismatch',
      name: 'Chalk “take in”',
      text: 'The API exists, but its shape differs from Node, or some options throw.',
      level: 'warning',
    },
    {
      key: 'web',
      label: 'web',
      name: 'Another maker’s piece',
      text: 'A Web API is missing on the target according to runtime-compat-data, which is generated and not always accurate.',
      level: 'warning',
    },
    {
      key: 'unknown',
      label: 'unknown',
      name: 'Folded under',
      text: 'Static analysis could not tell. edgefit reports it instead of letting it pass.',
      level: 'warning',
    },
    {
      key: 'guarded',
      label: 'guarded',
      name: 'Dart marked “checked first”',
      text: 'The code checks for the API before it uses it. The usage is left out of the list and does not fail the check.',
      level: 'hidden',
    },
  ];

  const LEVEL_WORDS: Record<Level, string> = {
    error: 'error',
    warning: 'warning',
    hidden: 'hidden, not counted',
  };

  // Tack acts out each mark. `web` has no pose of its own: like `unknown`, it is a doubt about the
  // data. A guarded usage is measured before it is cut, so Tack measures.
  const POSES: Record<Mark, Pose> = {
    unsupported: 'unsupported',
    mocked: 'mocked',
    mismatch: 'mismatch',
    web: 'unknown',
    unknown: 'unknown',
    guarded: 'scan',
    clean: 'clean',
  };

  const id = useId();
  const left = ENTRIES.slice(0, 3);
  const right = ENTRIES.slice(3);

  // Pointing at or focusing a mark previews it; a press keeps it, so a phone can show it too.
  const preview = ref<Mark | null>(null);
  const chosen = ref<Mark | null>(null);
  const active = computed(() => preview.value ?? chosen.value);
  const pose = computed<Pose>(() => (active.value === null ? 'idle' : POSES[active.value]));

  function toggle(mark: Mark): void {
    chosen.value = chosen.value === mark ? null : mark;
  }

  function show(mark: Mark | null): void {
    preview.value = mark;
  }
</script>

<template>
  <div
    class="ef-marks ef-w-paper"
    :data-active="active ?? undefined"
  >
    <div class="ef-marks-grid">
      <ul
        v-for="(column, side) in [left, right]"
        :key="side"
        class="ef-marks-list"
        :class="side === 0 ? 'is-left' : 'is-right'"
      >
        <li
          v-for="entry in column"
          :key="entry.key"
          class="ef-mark"
          :class="{ 'is-active': active === entry.key }"
          @pointerenter="show(entry.key)"
          @pointerleave="show(null)"
        >
          <h3 class="ef-mark-head">
            <button
              type="button"
              class="ef-mark-button"
              :aria-pressed="chosen === entry.key"
              :aria-describedby="`${id}-${entry.key}`"
              @click="toggle(entry.key)"
              @focus="show(entry.key)"
              @blur="show(null)"
            >
              <svg
                class="ef-mark-icon"
                viewBox="0 0 48 48"
                aria-hidden="true"
              >
                <rect
                  class="ef-mi-cloth"
                  x="3"
                  y="8"
                  width="42"
                  height="32"
                  rx="3"
                />
                <template v-if="entry.key === 'unsupported'">
                  <path
                    class="ef-mi-chalk"
                    d="M11 16l18 16M29 16 11 32"
                  />
                  <path
                    class="ef-mi-shaft"
                    d="M21 30 33 14"
                  />
                  <circle
                    class="ef-mi-head is-red"
                    cx="34"
                    cy="12.5"
                    r="6"
                  />
                  <circle
                    class="ef-mi-shine"
                    cx="32.3"
                    cy="10.8"
                    r="1.6"
                  />
                </template>
                <template v-else-if="entry.key === 'mocked'">
                  <path
                    class="ef-mi-baste"
                    d="M5 25h30"
                  />
                  <path
                    class="ef-mi-loose"
                    d="M35 25c7-1 8-9 2-11"
                  />
                </template>
                <template v-else-if="entry.key === 'mismatch'">
                  <path
                    class="ef-mi-take"
                    d="M37 11c-7 8-7 18 0 26"
                  />
                  <path
                    class="ef-mi-arrow"
                    d="M12 19h16m-5-4 5 4-5 4M12 31h16m-5-4 5 4-5 4"
                  />
                </template>
                <template v-else-if="entry.key === 'web'">
                  <path
                    class="ef-mi-other"
                    d="M12 14 40 12l2 22-28 3Z"
                  />
                  <path
                    class="ef-mi-other-lines"
                    d="M18 21h16M18 26h11"
                  />
                </template>
                <template v-else-if="entry.key === 'unknown'">
                  <path
                    class="ef-mi-fold"
                    d="M3 8v32h18Z"
                  />
                  <path
                    class="ef-mi-fold-edge"
                    d="M3 8 21 40"
                  />
                  <path
                    class="ef-mi-query"
                    d="M28 19c0-4 8-4 8 0 0 3-4 3-4 7M32 31v.5"
                  />
                </template>
                <template v-else>
                  <path
                    class="ef-mi-dart"
                    d="M13 10 24 34 35 10"
                  />
                  <path
                    class="ef-mi-shaft"
                    d="M24 34 34 20"
                  />
                  <circle
                    class="ef-mi-head is-pearl"
                    cx="35"
                    cy="18.5"
                    r="5"
                  />
                </template>
              </svg>
              <span class="ef-mark-titles">
                <code
                  class="ef-mark-label"
                  :class="`is-${entry.key}`"
                  >{{ entry.label }}</code
                >
                <span class="ef-mark-name">{{ entry.name }}</span>
              </span>
            </button>
          </h3>
          <p
            :id="`${id}-${entry.key}`"
            class="ef-mark-text"
          >
            {{ entry.text }}
            <span
              class="ef-w-badge"
              :class="`is-${entry.level}`"
              >{{ LEVEL_WORDS[entry.level] }}</span
            >
          </p>
        </li>
      </ul>

      <figure
        class="ef-marks-figure"
        aria-hidden="true"
      >
        <svg
          class="ef-marks-piece"
          viewBox="0 0 440 540"
        >
          <defs>
            <pattern
              :id="`${id}-cloth`"
              width="9"
              height="9"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(6)"
            >
              <rect
                width="9"
                height="9"
                fill="#bdc9d1"
              />
              <path
                d="M0 0v9"
                stroke="#aebbc4"
                stroke-width="1.2"
              />
            </pattern>
          </defs>

          <!-- The front bodice: centre front on the left, the armhole and side seam on the right. -->
          <path
            class="ef-pc-body"
            :fill="`url(#${id}-cloth)`"
            d="M40 134C92 130 124 98 132 40L298 76C288 150 316 196 374 214L394 500C300 514 140 514 40 500Z"
          />
          <path
            class="ef-pc-seam"
            d="M56 148C104 142 136 112 146 60L282 90C276 160 304 208 358 228L376 486C292 498 146 498 56 486Z"
          />
          <path
            class="ef-pc-notch"
            d="M40 300l-12-6v12zM384 360l12-5v11zM298 76l2-14 10 10z"
          />
          <g class="ef-pc-grain">
            <path d="M262 392v86" />
            <path d="m262 392-5 9m5-9 5 9m-5 77-5-9m5 9 5-9" />
          </g>

          <!-- clean: the verdict tag, sewn in at the neck. -->
          <g
            class="ef-pc-mark"
            data-mark="clean"
            transform="translate(96 96) rotate(5)"
          >
            <path
              class="ef-pc-tag"
              d="M0 0h88l16 17-16 17H0z"
            />
            <circle
              class="ef-pc-tag-eye"
              cx="88"
              cy="17"
              r="3.5"
            />
            <path
              class="ef-pc-tag-tick"
              d="m14 17 7 7 14-15"
            />
            <path
              class="ef-pc-tag-stitch"
              d="M50 9v16"
            />
          </g>

          <!-- web: another maker's piece, pinned on top. -->
          <g
            class="ef-pc-mark"
            data-mark="web"
            transform="translate(176 150) rotate(-5)"
          >
            <path
              class="ef-pc-other"
              d="M0 0 112-6l6 72L6 72Z"
            />
            <path
              class="ef-pc-other-lines"
              d="M18 22h70M18 36h52M18 50h62"
            />
            <path
              class="ef-pc-shaft"
              d="M104 4 96-24"
            />
            <circle
              class="ef-pc-head is-pearl"
              cx="95"
              cy="-27"
              r="7.5"
            />
          </g>

          <!-- unsupported: a red pin and a chalk cross at the armhole that will not close. -->
          <g
            class="ef-pc-mark"
            data-mark="unsupported"
            transform="translate(318 152)"
          >
            <path
              class="ef-pc-chalk"
              d="M-20-16 20 16M20-16-20 16"
            />
            <path
              class="ef-pc-shaft"
              d="M2 2 32-32"
            />
            <circle
              class="ef-pc-head is-red"
              cx="34"
              cy="-35"
              r="10"
            />
            <circle
              class="ef-pc-shine"
              cx="30.5"
              cy="-38.5"
              r="2.8"
            />
          </g>

          <!-- mocked: basting down the centre front, with its loose end. -->
          <g
            class="ef-pc-mark"
            data-mark="mocked"
          >
            <path
              class="ef-pc-baste"
              d="M64 178c6 70 8 140 6 214"
            />
            <path
              class="ef-pc-loose"
              d="M70 392c2 18 20 22 26 10 5-9-4-18-11-12"
            />
          </g>

          <!-- mismatch: take in at the side seam. -->
          <g
            class="ef-pc-mark"
            data-mark="mismatch"
          >
            <path
              class="ef-pc-take"
              d="M378 268c-34 26-34 84 0 110"
            />
            <path
              class="ef-pc-arrow"
              d="m318 300 24 6m-8-12 8 12-11 8m-13 52 24-4m-10-8 10 8-9 10"
            />
            <text
              class="ef-pc-chalk-text is-blue"
              x="250"
              y="342"
              transform="rotate(-7 250 342)"
            >
              take in
            </text>
          </g>

          <!-- guarded: a dart, checked first. -->
          <g
            class="ef-pc-mark"
            data-mark="guarded"
          >
            <path
              class="ef-pc-dart"
              d="M150 300 180 438 210 300"
            />
            <path
              class="ef-pc-shaft"
              d="M180 438 206 412"
            />
            <circle
              class="ef-pc-head is-pearl"
              cx="208"
              cy="409"
              r="7.5"
            />
            <text
              class="ef-pc-chalk-text"
              x="98"
              y="284"
              transform="rotate(-4 98 284)"
            >
              checked first
            </text>
          </g>

          <!-- unknown: the corner is folded under, so nobody can tell what is there. -->
          <g
            class="ef-pc-mark"
            data-mark="unknown"
          >
            <path
              class="ef-pc-fold"
              d="M40 420v80c34 4 68 6 100 7Z"
            />
            <path
              class="ef-pc-fold-edge"
              d="M40 420 140 507"
            />
            <text
              class="ef-pc-chalk-text is-big"
              x="60"
              y="486"
            >
              ?
            </text>
          </g>
        </svg>

        <div class="ef-marks-tack">
          <Tack :pose="pose" />
        </div>
      </figure>
    </div>

    <div
      class="ef-marks-clean"
      :class="{ 'is-active': active === 'clean' }"
      @pointerenter="show('clean')"
      @pointerleave="show(null)"
    >
      <h3 class="ef-mark-head">
        <button
          type="button"
          class="ef-mark-button"
          :aria-pressed="chosen === 'clean'"
          :aria-describedby="`${id}-clean`"
          @click="toggle('clean')"
          @focus="show('clean')"
          @blur="show(null)"
        >
          <svg
            class="ef-mark-icon"
            viewBox="0 0 48 48"
            aria-hidden="true"
          >
            <path
              class="ef-mi-tag"
              d="M6 12h28l9 12-9 12H6z"
            />
            <circle
              class="ef-mi-tag-eye"
              cx="34"
              cy="24"
              r="2.4"
            />
            <path
              class="ef-mi-tag-tick"
              d="m12 24 4.5 4.5 9-10"
            />
          </svg>
          <span class="ef-mark-titles">
            <span class="ef-mark-label is-clean">Clean run</span>
            <span class="ef-mark-name">The verdict tag</span>
          </span>
        </button>
      </h3>
      <div
        :id="`${id}-clean`"
        class="ef-marks-clean-body"
      >
        <p class="ef-marks-clean-line">
          <samp>No known incompatible reachable APIs found.</samp>
        </p>
        <p class="ef-mark-text">
          A clean run says exactly this. It means none of the APIs edgefit could see are known to be
          a problem. It is not a guarantee that the project works.
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped>
  .ef-marks {
    padding: 40px 40px 34px;
  }

  /* A seam allowance inside the edge, and a double balance notch: this piece is a back. */
  .ef-marks::before {
    content: '';
    position: absolute;
    inset: 7px;
    z-index: -1;
    border: 1.5px dashed var(--ef-paper-rule);
    border-radius: 2px;
    pointer-events: none;
  }

  .ef-marks::after {
    content: '';
    position: absolute;
    top: -1px;
    left: 30%;
    width: 30px;
    height: 8px;
    background: var(--ef-paper-rule);
    clip-path: path('M0 0H12L6 8ZM18 0H30L24 8Z');
    pointer-events: none;
  }

  .ef-marks-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(300px, 380px) minmax(0, 1fr);
    grid-template-areas: 'left piece right';
    gap: 28px;
    align-items: center;
  }

  .ef-marks-list {
    display: grid;
    gap: 14px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .ef-marks-list.is-left {
    grid-area: left;
  }

  .ef-marks-list.is-right {
    grid-area: right;
  }

  .ef-mark {
    margin: 0;
    padding: 6px 8px 10px;
    border-radius: 6px;
    transition: background-color var(--ef-dur-fast) var(--ef-ease-out);
  }

  .ef-mark.is-active,
  .ef-marks-clean.is-active {
    background-color: var(--ef-paper-2);
  }

  .ef-mark-head {
    margin: 0;
    padding: 0;
    font-family: var(--vp-font-family-base);
    font-size: inherit;
    letter-spacing: normal;
    line-height: inherit;
  }

  .ef-mark-button {
    display: grid;
    grid-template-columns: 48px minmax(0, 1fr);
    gap: 14px;
    align-items: center;
    width: 100%;
    min-height: 48px;
    padding: 0;
    border-radius: 4px;
    color: inherit;
    text-align: left;
    cursor: pointer;
    transition: scale var(--ef-dur-press) var(--ef-ease-out);
  }

  .ef-mark-button:active {
    scale: 0.97;
  }

  .ef-mark-button:focus-visible {
    outline: 2px solid var(--ef-focus);
    outline-offset: 4px;
  }

  .ef-mark-icon {
    width: 48px;
    height: 48px;
    overflow: visible;
    transition: transform var(--ef-dur) var(--ef-ease-out);
  }

  .ef-mark-button[aria-pressed='true'] .ef-mark-icon {
    transform: rotate(-6deg) scale(1.06);
  }

  .ef-mark-titles {
    display: grid;
    gap: 1px;
  }

  .ef-mark-label {
    justify-self: start;
    padding: 0;
    background: none;
    font-family: var(--vp-font-family-mono);
    font-size: 16px;
    line-height: 1.3;
  }

  .ef-mark-label.is-unsupported,
  .ef-mark-label.is-mocked {
    color: var(--ef-status-unsupported);
  }

  .ef-mark-label.is-mismatch {
    color: var(--ef-status-mismatch);
  }

  .ef-mark-label.is-web {
    color: var(--ef-status-web);
  }

  .ef-mark-label.is-unknown {
    color: var(--ef-status-unknown);
  }

  .ef-mark-label.is-guarded {
    color: var(--ef-paper-ink);
  }

  .ef-mark-label.is-clean {
    color: var(--ef-status-fit);
    font-family: var(--ef-font-display);
    font-size: 19px;
    font-weight: 800;
    font-stretch: 104%;
  }

  .ef-mark-name {
    color: var(--ef-paper-ink);
    font-size: 16px;
    font-weight: 600;
    line-height: 1.3;
  }

  .ef-mark-text {
    max-width: none;
    margin: 6px 0 0 62px;
    color: var(--ef-paper-ink-2);
    font-size: 15.5px;
    line-height: 1.55;
  }

  .ef-mark-text .ef-w-badge {
    margin-left: 4px;
    vertical-align: 1px;
  }

  /* ---- The pattern piece and Tack. ---- */

  .ef-marks-figure {
    grid-area: piece;
    position: relative;
    margin: 0;
    padding-bottom: 14%;
  }

  .ef-marks-piece {
    display: block;
    width: 88%;
    height: auto;
    overflow: visible;
    filter: drop-shadow(0 8px 10px rgb(20 32 43 / 0.22));
  }

  .ef-pc-body {
    stroke: var(--ef-ink);
    stroke-linejoin: round;
    stroke-width: 3;
  }

  .ef-pc-seam {
    fill: none;
    stroke: var(--ef-ink);
    stroke-dasharray: 7 5;
    stroke-width: 1.4;
    opacity: 0.5;
  }

  .ef-pc-notch {
    fill: var(--ef-ink);
  }

  .ef-pc-grain {
    fill: none;
    stroke: var(--ef-ink);
    stroke-linecap: round;
    stroke-width: 1.6;
    opacity: 0.55;
  }

  .ef-pc-mark {
    transition: opacity var(--ef-dur-fast) var(--ef-ease-out);
  }

  /* When a mark is chosen, the others step back. */
  .ef-marks[data-active] .ef-pc-mark {
    opacity: 0.22;
  }

  .ef-marks[data-active='unsupported'] .ef-pc-mark[data-mark='unsupported'],
  .ef-marks[data-active='mocked'] .ef-pc-mark[data-mark='mocked'],
  .ef-marks[data-active='mismatch'] .ef-pc-mark[data-mark='mismatch'],
  .ef-marks[data-active='web'] .ef-pc-mark[data-mark='web'],
  .ef-marks[data-active='unknown'] .ef-pc-mark[data-mark='unknown'],
  .ef-marks[data-active='guarded'] .ef-pc-mark[data-mark='guarded'],
  .ef-marks[data-active='clean'] .ef-pc-mark[data-mark='clean'] {
    opacity: 1;
  }

  .ef-pc-tag,
  .ef-mi-tag {
    fill: var(--ef-tape);
    stroke: var(--ef-ink);
    stroke-linejoin: round;
    stroke-width: 2.2;
  }

  .ef-pc-tag-eye,
  .ef-mi-tag-eye {
    fill: var(--ef-ink);
  }

  .ef-pc-tag-tick,
  .ef-mi-tag-tick {
    fill: none;
    stroke: var(--ef-ink);
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-width: 3.2;
  }

  .ef-mi-tag-tick {
    stroke-width: 2.6;
  }

  .ef-pc-tag-stitch {
    stroke: var(--ef-ink);
    stroke-dasharray: 3 3;
    stroke-width: 1.4;
    opacity: 0.6;
  }

  .ef-pc-other,
  .ef-mi-other {
    fill: #efe4d1;
    stroke: #8a5a2b;
    stroke-dasharray: 12 4 2 4;
    stroke-width: 2.2;
  }

  .ef-mi-other {
    stroke-dasharray: 6 2 1 2;
    stroke-width: 1.6;
  }

  .ef-pc-other-lines,
  .ef-mi-other-lines {
    stroke: #8a5a2b;
    stroke-width: 2;
  }

  .ef-mi-other-lines {
    stroke-width: 1.6;
  }

  .ef-pc-shaft,
  .ef-mi-shaft {
    stroke: #6f7a82;
    stroke-linecap: round;
    stroke-width: 4;
  }

  .ef-mi-shaft {
    stroke-width: 2.6;
  }

  .ef-pc-head,
  .ef-mi-head {
    stroke: var(--ef-ink);
    stroke-width: 2.4;
  }

  .ef-mi-head {
    stroke-width: 1.8;
  }

  .ef-pc-head.is-red,
  .ef-mi-head.is-red {
    fill: var(--ef-unsupported-pin);
  }

  .ef-pc-head.is-pearl,
  .ef-mi-head.is-pearl {
    fill: var(--ef-pearl);
  }

  .ef-pc-shine,
  .ef-mi-shine {
    fill: #ffffff;
  }

  .ef-pc-chalk,
  .ef-mi-chalk {
    fill: none;
    stroke: #ffffff;
    stroke-linecap: round;
    stroke-width: 6;
  }

  .ef-mi-chalk {
    stroke-width: 3.4;
  }

  .ef-pc-baste,
  .ef-mi-baste {
    fill: none;
    stroke: #d23a30;
    stroke-dasharray: 16 11;
    stroke-linecap: round;
    stroke-width: 3.4;
  }

  .ef-mi-baste {
    stroke-dasharray: 7 5;
    stroke-width: 2.6;
  }

  .ef-pc-loose,
  .ef-mi-loose {
    fill: none;
    stroke: #d23a30;
    stroke-linecap: round;
    stroke-width: 3;
  }

  .ef-mi-loose {
    stroke-width: 2.2;
  }

  .ef-pc-take,
  .ef-mi-take {
    fill: none;
    stroke: #2a62bc;
    stroke-dasharray: 9 7;
    stroke-linecap: round;
    stroke-width: 4.5;
  }

  .ef-mi-take {
    stroke-dasharray: 4 3;
    stroke-width: 2.8;
  }

  .ef-pc-arrow,
  .ef-mi-arrow {
    fill: none;
    stroke: #2a62bc;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-width: 3.6;
  }

  .ef-mi-arrow {
    stroke-width: 2.4;
  }

  .ef-pc-dart,
  .ef-mi-dart {
    fill: none;
    stroke: var(--ef-ink);
    stroke-dasharray: 6 5;
    stroke-width: 2.6;
  }

  .ef-mi-dart {
    stroke-dasharray: 3 2.4;
    stroke-width: 2;
  }

  .ef-pc-fold,
  .ef-mi-fold {
    fill: #9aa8b2;
    stroke: var(--ef-ink);
    stroke-linejoin: round;
    stroke-width: 2.6;
  }

  .ef-mi-fold {
    stroke-width: 0;
  }

  .ef-pc-fold-edge,
  .ef-mi-fold-edge {
    stroke: var(--ef-ink);
    stroke-width: 2.6;
  }

  .ef-mi-fold-edge {
    stroke-width: 1.8;
  }

  .ef-mi-query {
    fill: none;
    stroke: var(--ef-ink);
    stroke-linecap: round;
    stroke-width: 2.6;
  }

  .ef-mi-cloth {
    fill: #bdc9d1;
  }

  .ef-pc-chalk-text {
    fill: var(--ef-ink);
    font-family: var(--ef-font-chalk);
    font-size: 22px;
    font-weight: 700;
  }

  .ef-pc-chalk-text.is-blue {
    fill: #2a62bc;
    font-size: 30px;
  }

  .ef-pc-chalk-text.is-big {
    font-size: 36px;
  }

  .ef-marks-tack {
    --tk-shadow: #14202b;
    position: absolute;
    right: -8%;
    bottom: 0;
    width: 50%;
  }

  /* ---- The clean run, along the bottom of the sheet under a seam. ---- */

  .ef-marks-clean {
    display: grid;
    grid-template-columns: minmax(0, 300px) minmax(0, 1fr);
    gap: 8px 28px;
    align-items: start;
    margin-top: 30px;
    padding: 22px 8px 10px;
    border-radius: 6px;
    background-image: repeating-linear-gradient(
      90deg,
      var(--ef-paper-rule) 0 8px,
      transparent 8px 13px
    );
    background-repeat: no-repeat;
    background-size: 100% 1.5px;
    transition: background-color var(--ef-dur-fast) var(--ef-ease-out);
  }

  .ef-marks-clean-body {
    padding-top: 2px;
  }

  .ef-marks-clean-line {
    max-width: none;
    margin: 0;
    line-height: 1.4;
  }

  .ef-marks-clean-line samp {
    color: var(--ef-status-fit);
    font-family: var(--vp-font-family-mono);
    font-size: 17px;
  }

  .ef-marks-clean .ef-mark-text {
    margin: 6px 0 0;
    max-width: 70ch;
  }

  @media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
    .ef-mark:hover .ef-mark-icon,
    .ef-marks-clean:hover .ef-mark-icon {
      transform: rotate(-6deg) scale(1.06);
    }
  }

  @media (width < 1100px) {
    .ef-marks-grid {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      grid-template-areas:
        'piece piece'
        'left right';
      row-gap: 34px;
    }

    .ef-marks-figure {
      justify-self: center;
      width: min(100%, 400px);
    }
  }

  @media (width < 720px) {
    .ef-marks {
      padding: 24px 16px 20px;
    }

    .ef-marks-grid {
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas:
        'piece'
        'left'
        'right';
      row-gap: 14px;
    }

    .ef-marks-figure {
      width: min(100%, 320px);
      margin-bottom: 10px;
    }

    .ef-marks-clean {
      grid-template-columns: minmax(0, 1fr);
      margin-top: 22px;
    }

    .ef-mark-text {
      margin-left: 0;
    }

    .ef-marks-clean .ef-mark-text,
    .ef-marks-clean-line {
      margin-left: 0;
    }
  }
</style>
