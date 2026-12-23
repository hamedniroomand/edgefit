<script setup lang="ts">
  // One spool of thread per runtime, in that runtime's thread. Pointing at a spool picks out its
  // outline in the wordmark. They are decoration for a pointer, so they are hidden from assistive
  // technology; the outlines are named in the key on the sheet.
  const emit = defineEmits<{ highlight: [target: string | undefined] }>();

  const SPOOLS = [
    { target: 'workerd', x: 6, y: 18, h: 104, tilt: 0 },
    { target: 'bun', x: 92, y: 0, h: 100, tilt: 0 },
    { target: 'deno', x: 176, y: 26, h: 98, tilt: 0 },
    { target: 'vercel-edge', x: 38, y: 168, h: 96, tilt: 0 },
    { target: 'netlify-edge', x: 150, y: 190, h: 70, tilt: 90 },
  ] as const;

  const WINDS = Array.from({ length: 9 }, (_, index) => index);
</script>

<template>
  <svg
    class="ef-spools"
    viewBox="0 0 280 290"
    aria-hidden="true"
    focusable="false"
  >
    <g
      v-for="spool in SPOOLS"
      :key="spool.target"
      class="ef-spool"
      :class="`ef-spool-${spool.target}`"
      :transform="`translate(${spool.x} ${spool.y})`"
      @pointerenter="emit('highlight', spool.target)"
      @pointerleave="emit('highlight', undefined)"
    >
      <g class="ef-spool-body">
        <g :transform="spool.tilt === 0 ? undefined : `rotate(${spool.tilt} 40 ${spool.h / 2})`">
          <ellipse
            cx="40"
            :cy="spool.h + 8"
            rx="36"
            ry="6"
            class="ef-spool-shadow"
          />
          <rect
            x="10"
            y="10"
            width="60"
            :height="spool.h - 12"
            rx="4"
            class="ef-spool-thread"
          />
          <path
            v-for="wind in WINDS"
            :key="wind"
            :d="`M10,${14 + (wind * (spool.h - 20)) / 9} l60,6`"
            class="ef-spool-wind"
          />
          <rect
            x="2"
            y="2"
            width="76"
            height="10"
            rx="3"
            class="ef-spool-flange"
          />
          <rect
            x="2"
            :y="spool.h - 4"
            width="76"
            height="10"
            rx="3"
            class="ef-spool-flange"
          />
        </g>
      </g>
    </g>
    <g class="ef-chalk-wedge">
      <path d="M218,170 l40,-12 l6,16 l-40,12 Z" />
    </g>
  </svg>
</template>

<style scoped>
  .ef-spools {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
  }

  .ef-spool {
    cursor: default;
  }

  .ef-spool-bun {
    --spool: #b8336a;
  }

  .ef-spool-workerd {
    --spool: #c4521a;
  }

  .ef-spool-deno {
    --spool: #3a4a8c;
  }

  .ef-spool-netlify-edge {
    --spool: #0b7a73;
  }

  .ef-spool-vercel-edge {
    --spool: #7a55c9;
  }

  .ef-spool-body {
    transition: transform var(--ef-dur) var(--ef-ease-out);
    transform-box: fill-box;
    transform-origin: 50% 100%;
  }

  @media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
    .ef-spool:hover .ef-spool-body {
      transform: translateY(-5px) rotate(-3deg);
    }
  }

  .ef-spool-shadow {
    fill: #06281a;
    opacity: 0.32;
  }

  .ef-spool-thread {
    fill: var(--spool);
    stroke: var(--ef-ink);
    stroke-width: 2.5;
  }

  .ef-spool-wind {
    stroke: rgb(255 255 255 / 0.22);
    stroke-width: 2;
  }

  .ef-spool-flange {
    fill: #d9b483;
    stroke: var(--ef-ink);
    stroke-width: 2.5;
  }

  .ef-chalk-wedge path {
    fill: #8fb5e8;
    stroke: var(--ef-ink);
    stroke-width: 2.2;
    stroke-linejoin: round;
  }
</style>
