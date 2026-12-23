<script setup lang="ts">
  import { useId, useTemplateRef } from 'vue';

  import { tapePath } from './moment.ts';
  import type { Point } from './moment.ts';

  // The tape measure that runs from Tack's paw. Its user units are CSS pixels of the hero, so the
  // hero draws it from measured points. Numbers past the end of the path are not drawn.
  const id = useId();
  const NUMBERS = Array.from({ length: 120 }, (_, index) => index + 1);

  const path = useTemplateRef<SVGPathElement>('path');
  const tab = useTemplateRef<SVGGElement>('tab');
  const root = useTemplateRef<SVGSVGElement>('root');

  /** Draws the tape from a point to another, in pixels of the hero. Returns the end and its angle. */
  function draw(from: Point, to: Point, hanging: boolean): { end: Point; angle: number } {
    if (path.value === null || tab.value === null) {
      return { end: to, angle: 0 };
    }
    path.value.setAttribute('d', tapePath(from, to, hanging));
    const length = path.value.getTotalLength();
    const end = path.value.getPointAtLength(length);
    const before = path.value.getPointAtLength(Math.max(0, length - 2));
    const angle = (Math.atan2(end.y - before.y, end.x - before.x) * 180) / Math.PI;
    tab.value.setAttribute('transform', `translate(${end.x} ${end.y}) rotate(${angle})`);
    root.value?.classList.add('is-drawn');
    return { end: { x: end.x, y: end.y }, angle };
  }

  defineExpose({ draw });
</script>

<template>
  <svg
    ref="root"
    class="ef-tape"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <path
        :id="`${id}-path`"
        ref="path"
        d="M0,0"
      />
    </defs>
    <use
      :href="`#${id}-path`"
      class="ef-tape-edge"
    />
    <use
      :href="`#${id}-path`"
      class="ef-tape-band"
    />
    <use
      :href="`#${id}-path`"
      class="ef-tape-ticks"
    />
    <use
      :href="`#${id}-path`"
      class="ef-tape-cover"
    />
    <use
      :href="`#${id}-path`"
      class="ef-tape-ticks-5"
    />
    <use
      :href="`#${id}-path`"
      class="ef-tape-cover-2"
    />
    <text
      v-for="number in NUMBERS"
      :key="number"
      class="ef-tape-number"
      :class="{ 'is-red': number % 10 === 0 }"
      dy="3.2"
    >
      <textPath
        :href="`#${id}-path`"
        :startOffset="number * 20 - 4"
      >
        {{ number }}
      </textPath>
    </text>
    <g
      ref="tab"
      class="ef-tape-tab"
    >
      <path d="M-2,-17 h12 v34 h-12 Z" />
      <path
        d="M10,-17 h5 v34 h-5"
        class="ef-tape-tab-side"
      />
      <circle
        cx="4"
        cy="0"
        r="2"
      />
    </g>
  </svg>
</template>

<style scoped>
  .ef-tape {
    position: absolute;
    inset: 0;
    z-index: 5;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
    opacity: 0;
  }

  .ef-tape.is-drawn {
    opacity: 1;
  }

  .ef-tape use {
    fill: none;
    stroke-linecap: butt;
    stroke-linejoin: round;
  }

  .ef-tape-edge {
    stroke: var(--ef-tape-edge);
    stroke-width: 31;
  }

  .ef-tape-band {
    stroke: var(--ef-tape);
    stroke-width: 28;
  }

  .ef-tape-ticks {
    stroke: var(--ef-ink);
    stroke-width: 28;
    stroke-dasharray: 1 3;
    opacity: 0.8;
  }

  .ef-tape-cover {
    stroke: var(--ef-tape);
    stroke-width: 19;
  }

  .ef-tape-ticks-5 {
    stroke: var(--ef-ink);
    stroke-width: 28;
    stroke-dasharray: 1.4 18.6;
  }

  .ef-tape-cover-2 {
    stroke: var(--ef-tape);
    stroke-width: 8;
  }

  .ef-tape-number {
    fill: var(--ef-ink);
    font-family: var(--vp-font-family-base);
    font-size: 9px;
    font-weight: 600;
  }

  .ef-tape-number.is-red {
    fill: var(--ef-tape-red);
    font-weight: 700;
  }

  .ef-tape-tab path {
    fill: #c9d0d5;
    stroke: var(--ef-ink);
    stroke-width: 2;
    stroke-linejoin: round;
  }

  .ef-tape-tab .ef-tape-tab-side {
    fill: #9aa3aa;
  }

  .ef-tape-tab circle {
    fill: #7d878e;
  }
</style>
