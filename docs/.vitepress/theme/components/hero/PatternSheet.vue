<script setup lang="ts">
  import { useId, useTemplateRef } from 'vue';

  import type { Point } from './moment.ts';

  // The pattern sheet: the wordmark printed as a garment pattern. Each runtime is one nested
  // outline, in the line style `edgefit compare` uses for it. The dot of the i is a pin.
  const props = defineProps<{ version: string; highlight?: string | undefined; fit?: boolean }>();

  const id = useId();
  const word = 'edgefıt';
  // The dotless i is the sixth letter. Its pin is placed from its laid-out extent.
  const dotlessIndex = 5;

  const RINGS = [
    { target: 'vercel-edge', mask: 57, width: 61 },
    { target: 'netlify-edge', mask: 45, width: 49 },
    { target: 'deno', mask: 33, width: 37 },
    { target: 'bun', mask: 21, width: 25 },
    { target: 'workerd', mask: 9, width: 13 },
  ] as const;

  const KEY = [
    { target: 'workerd', x: 0 },
    { target: 'bun', x: 102 },
    { target: 'deno', x: 166 },
    { target: 'netlify-edge', x: 240 },
    { target: 'vercel-edge', x: 364 },
  ] as const;

  const svg = useTemplateRef<SVGSVGElement>('svg');
  const wordmark = useTemplateRef<SVGGElement>('wordmark');
  const ink = useTemplateRef<SVGTextElement>('ink');
  const pin = useTemplateRef<SVGGElement>('pin');

  function placePin(): void {
    if (ink.value === null || pin.value === null) {
      return;
    }
    try {
      const box = ink.value.getExtentOfChar(dotlessIndex);
      pin.value.setAttribute(
        'transform',
        `translate(${box.x + box.width / 2 + 2} ${box.y + 18}) rotate(-8)`,
      );
    } catch {
      // The text is not laid out yet, for example while the sheet is hidden.
    }
  }

  /** Sets Anybody's width axis on every copy of the word, then moves the pin with the i. */
  function setWidth(percent: number): void {
    wordmark.value?.style.setProperty('--ef-wdth', `${percent}%`);
    placePin();
  }

  function toClient(point: Point): Point {
    const matrix = svg.value?.getScreenCTM();
    if (matrix === null || matrix === undefined) {
      return point;
    }
    const result = new DOMPoint(point.x, point.y).matrixTransform(matrix);
    return { x: result.x, y: result.y };
  }

  /** Where the tape rests: the right end of the word, near its baseline, in client pixels. */
  function restPoint(): Point {
    if (ink.value === null) {
      return { x: 0, y: 0 };
    }
    const box = ink.value.getBBox();
    return toClient({ x: box.x + box.width, y: box.y + box.height * 0.9 });
  }

  /** On a phone, the sheet is cropped to the word at its fitted width, so the word fills the width. */
  function frame(phone: boolean, fitWidth: number): void {
    if (svg.value === null || ink.value === null || wordmark.value === null) {
      return;
    }
    if (!phone) {
      svg.value.setAttribute('viewBox', '0 0 1200 320');
      return;
    }
    const current = wordmark.value.style.getPropertyValue('--ef-wdth');
    wordmark.value.style.setProperty('--ef-wdth', `${fitWidth}%`);
    const box = ink.value.getBBox();
    if (current === '') {
      wordmark.value.style.removeProperty('--ef-wdth');
    } else {
      wordmark.value.style.setProperty('--ef-wdth', current);
    }
    svg.value.setAttribute(
      'viewBox',
      `${box.x - 52} ${box.y - 40} ${box.width + 104} ${box.height + 76}`,
    );
  }

  defineExpose({ setWidth, placePin, restPoint, frame });
</script>

<template>
  <svg
    ref="svg"
    class="ef-sheet"
    viewBox="0 0 1200 320"
    preserveAspectRatio="xMidYMid meet"
    aria-hidden="true"
    focusable="false"
    overflow="visible"
  >
    <defs>
      <pattern
        :id="`${id}-dots`"
        width="40"
        height="40"
        patternUnits="userSpaceOnUse"
      >
        <path
          d="M20,16 v8 M16,20 h8"
          class="ef-sheet-cross"
        />
      </pattern>
      <filter
        :id="`${id}-shadow`"
        x="-5%"
        y="-10%"
        width="110%"
        height="130%"
      >
        <feDropShadow
          dx="0"
          dy="10"
          stdDeviation="12"
          flood-color="#06281a"
          flood-opacity="0.38"
        />
      </filter>
      <clipPath :id="`${id}-clip`">
        <path
          d="M8,14 L404,6 L796,12 L1192,4 L1196,160 L1190,312 L798,306 L402,314 L6,308 L10,160 Z"
        />
      </clipPath>
    </defs>

    <path
      class="ef-sheet-paper"
      :filter="`url(#${id}-shadow)`"
      d="M8,14 L404,6 L796,12 L1192,4 L1196,160 L1190,312 L798,306 L402,314 L6,308 L10,160 Z"
    />
    <path
      d="M8,14 L404,6 L796,12 L1192,4 L1196,160 L1190,312 L798,306 L402,314 L6,308 L10,160 Z"
      :fill="`url(#${id}-dots)`"
    />

    <!-- Fold creases in the tissue. -->
    <path
      d="M330,6 L455,314"
      class="ef-sheet-crease"
      stroke-width="22"
    />
    <path
      d="M342,6 L467,314"
      class="ef-sheet-crease-light"
    />
    <path
      d="M900,10 L864,308"
      class="ef-sheet-crease"
      stroke-width="30"
    />

    <g class="ef-sheet-extra">
      <g class="ef-sheet-mark">
        <path d="M44,110 H30 V280 H44" />
        <path d="M30,110 l8,-5 M30,110 l8,5 M30,280 l8,-5 M30,280 l8,5" />
      </g>
      <text
        x="22"
        y="195"
        transform="rotate(-90 22 195)"
        text-anchor="middle"
        class="ef-sheet-note"
      >
        place on fold
      </text>
      <g class="ef-sheet-mark">
        <path d="M1166,96 V250" />
        <path d="M1166,96 l-5,10 M1166,96 l5,10 M1166,250 l-5,-10 M1166,250 l5,-10" />
      </g>
      <text
        x="1158"
        y="173"
        transform="rotate(-90 1158 173)"
        text-anchor="middle"
        class="ef-sheet-note"
      >
        grainline
      </text>
      <text
        x="70"
        y="52"
        class="ef-sheet-name"
      >
        edgefit
      </text>
      <text
        x="70"
        y="73"
        class="ef-sheet-note"
      >
        Pattern {{ props.version }}
      </text>
      <text
        x="70"
        y="92"
        class="ef-sheet-note"
      >
        Node.js compatibility checker
      </text>

      <g
        class="ef-sheet-key"
        transform="translate(632 42)"
      >
        <text
          x="0"
          y="-19"
          class="ef-sheet-note"
        >
          One outline per runtime, as in
          <tspan class="ef-sheet-mono">edgefit compare</tspan>
        </text>
        <g
          v-for="entry in KEY"
          :key="entry.target"
          :transform="`translate(${entry.x} 0)`"
          :class="`ef-key-${entry.target}`"
        >
          <path
            d="M0,0 h26"
            :class="`ef-ring-${entry.target}`"
          />
          <text
            x="32"
            y="5"
          >
            {{ entry.target }}
          </text>
        </g>
      </g>

      <path
        d="M1104,286 l7,-12 l7,12 M1120,286 l7,-12 l7,12 M474,300 l7,-12 l7,12"
        class="ef-sheet-notch"
      />
    </g>

    <g
      ref="wordmark"
      class="ef-wm"
      :class="[
        { 'is-fit': props.fit },
        props.highlight === undefined ? '' : `is-hl is-hl-${props.highlight}`,
      ]"
      :clip-path="`url(#${id}-clip)`"
    >
      <defs>
        <mask
          v-for="ring in RINGS"
          :id="`${id}-${ring.target}`"
          :key="ring.target"
          maskUnits="userSpaceOnUse"
          x="-400"
          y="-200"
          width="2000"
          height="700"
        >
          <rect
            x="-400"
            y="-200"
            width="2000"
            height="700"
            fill="#fff"
          />
          <text
            class="ef-wm-t"
            x="600"
            y="240"
            fill="#000"
            stroke="#000"
            :stroke-width="ring.mask"
          >
            {{ word }}
          </text>
        </mask>
      </defs>
      <g class="ef-wm-letters">
        <text
          v-for="ring in RINGS"
          :key="ring.target"
          class="ef-wm-t ef-wm-ring"
          :class="`ef-ring-${ring.target}`"
          x="600"
          y="240"
          :stroke-width="ring.width"
          :mask="`url(#${id}-${ring.target})`"
        >
          {{ word }}
        </text>
        <text
          ref="ink"
          class="ef-wm-t ef-wm-ink"
          x="600"
          y="240"
        >
          {{ word }}
        </text>
        <g
          ref="pin"
          class="ef-wm-pin"
          transform="translate(860 63) rotate(-8)"
        >
          <line
            x1="0"
            y1="0"
            x2="34"
            y2="40"
            class="ef-pin-shaft"
          />
          <line
            x1="0"
            y1="0"
            x2="34"
            y2="40"
            class="ef-pin-shine"
          />
          <circle
            r="19"
            class="ef-wm-pin-head"
          />
          <ellipse
            cx="-6"
            cy="-7"
            rx="6"
            ry="4.4"
            fill="#fff"
            opacity="0.9"
          />
        </g>
      </g>
    </g>

    <g
      class="ef-sheet-extra"
      aria-hidden="true"
    >
      <g transform="translate(1168 30) rotate(30)">
        <line
          x1="0"
          y1="0"
          x2="0"
          y2="38"
          class="ef-pin-shaft ef-pin-thin"
        />
        <circle
          r="8"
          class="ef-sheet-pin-head"
        />
      </g>
      <g transform="translate(30 290) rotate(-140)">
        <line
          x1="0"
          y1="0"
          x2="0"
          y2="38"
          class="ef-pin-shaft ef-pin-thin"
        />
        <circle
          r="8"
          class="ef-sheet-pin-head"
        />
      </g>
    </g>
  </svg>
</template>

<style scoped>
  .ef-sheet {
    /* The sheet is printed tissue in both colour schemes, so its threads keep their day colours. */
    --ef-t-workerd: #c4521a;
    --ef-t-bun: #b8336a;
    --ef-t-deno: #3a4a8c;
    --ef-t-netlify-edge: #0b7a73;
    --ef-t-vercel-edge: #7a55c9;
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .ef-sheet-paper {
    fill: var(--ef-tissue);
  }

  .ef-sheet-cross {
    fill: none;
    stroke: #c9d6cf;
    stroke-width: 1;
  }

  .ef-sheet-crease {
    stroke: var(--ef-ink);
    stroke-opacity: 0.05;
  }

  .ef-sheet-crease-light {
    stroke: #fff;
    stroke-opacity: 0.7;
    stroke-width: 2;
  }

  .ef-sheet-mark {
    fill: none;
    stroke: #4a5a66;
    stroke-width: 1.6;
  }

  .ef-sheet-note {
    fill: var(--ef-ink-2);
    font-family: var(--vp-font-family-base);
    font-size: 15px;
    font-weight: 500;
  }

  .ef-sheet-name {
    fill: var(--ef-ink);
    font-family: var(--ef-font-display);
    font-size: 26px;
    font-weight: 800;
    font-stretch: 110%;
  }

  .ef-sheet-mono {
    font-family: var(--vp-font-family-mono);
    font-size: 14px;
  }

  .ef-sheet-key path {
    fill: none;
    stroke-width: 3.2;
  }

  .ef-sheet-key text {
    fill: var(--ef-ink-2);
    font-family: var(--vp-font-family-base);
    font-size: 14px;
    font-weight: 500;
  }

  .ef-sheet-notch {
    fill: none;
    stroke: var(--ef-ink-2);
    stroke-width: 1.8;
    stroke-linejoin: round;
    opacity: 0.7;
  }

  .ef-pin-shaft {
    stroke: #7d878e;
    stroke-width: 5;
    stroke-linecap: round;
  }

  .ef-pin-thin {
    stroke-width: 3.4;
  }

  .ef-pin-shine {
    stroke: #c9d0d5;
    stroke-width: 2;
    stroke-linecap: round;
  }

  .ef-sheet-pin-head {
    fill: var(--ef-pearl);
    stroke: var(--ef-ink);
    stroke-width: 2.2;
  }

  /* The word. Its width comes from --ef-wdth, which the hero moment animates. */
  .ef-wm {
    --ef-wdth: 108%;
  }

  .ef-wm-t {
    font-family: var(--ef-font-display);
    font-size: 196px;
    font-weight: 900;
    font-stretch: var(--ef-wdth);
    letter-spacing: 7px;
    text-anchor: middle;
  }

  .ef-wm-ink {
    fill: var(--ef-ink);
  }

  .ef-wm-ring {
    fill: none;
    stroke-linejoin: round;
    transition:
      opacity var(--ef-dur) var(--ef-ease-out),
      stroke-width var(--ef-dur) var(--ef-ease-out);
  }

  .ef-ring-workerd {
    stroke: var(--ef-t-workerd);
  }

  .ef-ring-bun {
    stroke: var(--ef-t-bun);
    stroke-dasharray: 24 7;
  }

  .ef-ring-deno {
    stroke: var(--ef-t-deno);
    stroke-dasharray: 20 6 4 6;
  }

  .ef-ring-netlify-edge {
    stroke: var(--ef-t-netlify-edge);
    stroke-dasharray: 4 5;
  }

  .ef-ring-vercel-edge {
    stroke: var(--ef-t-vercel-edge);
    stroke-dasharray: 18 5 4 5 4 5;
  }

  .ef-sheet-key .ef-ring-bun {
    stroke-dasharray: 8 4;
  }

  .ef-sheet-key .ef-ring-deno {
    stroke-dasharray: 8 3 2 3;
  }

  .ef-sheet-key .ef-ring-netlify-edge {
    stroke-dasharray: 2 3.5;
  }

  .ef-sheet-key .ef-ring-vercel-edge {
    stroke-dasharray: 7 3 2 3 2 3;
  }

  /* Pointing at a spool picks out that runtime's outline. */
  .ef-wm.is-hl .ef-wm-ring {
    opacity: 0.18;
  }

  .ef-wm.is-hl-workerd .ef-ring-workerd,
  .ef-wm.is-hl-bun .ef-ring-bun,
  .ef-wm.is-hl-deno .ef-ring-deno,
  .ef-wm.is-hl-netlify-edge .ef-ring-netlify-edge,
  .ef-wm.is-hl-vercel-edge .ef-ring-vercel-edge {
    opacity: 1;
  }

  .ef-wm-pin-head {
    fill: var(--ef-pearl);
    stroke: var(--ef-ink);
    stroke-width: 3.4;
    transition: fill var(--ef-dur) var(--ef-ease-out);
  }

  .ef-wm.is-fit .ef-wm-pin-head {
    fill: var(--ef-fit-pin);
  }

  :global(.dark .ef-sheet-paper) {
    fill: #e4ebe7;
  }
</style>
