<script setup lang="ts">
  // What is printed on a cutting mat: centimetre numbers along the edges, circle guides and angle
  // lines. The grid itself is the page background. A grid square is 1 cm, 20 px.
  const ACROSS = Array.from({ length: 28 }, (_, index) => index + 1);
  const DOWN = Array.from({ length: 10 }, (_, index) => index + 1);
</script>

<template>
  <svg
    class="ef-mat-print"
    aria-hidden="true"
    focusable="false"
  >
    <g class="ef-mat-guides">
      <circle
        cx="82%"
        cy="46%"
        r="300"
      />
      <circle
        cx="82%"
        cy="46%"
        r="180"
        class="is-strong"
      />
      <line
        x1="0"
        y1="100%"
        x2="62%"
        y2="22%"
      />
      <line
        x1="18%"
        y1="100%"
        x2="54%"
        y2="0"
      />
    </g>
    <text
      x="54%"
      y="70%"
      class="ef-mat-angle"
    >
      30°
    </text>
    <g class="ef-mat-across">
      <text
        v-for="n in ACROSS"
        :key="n"
        :x="n * 100 + 5"
        y="20"
      >
        {{ n * 5 }}
      </text>
    </g>
    <g class="ef-mat-down">
      <template
        v-for="n in DOWN"
        :key="n"
      >
        <line
          x1="0"
          :y1="n * 100"
          x2="14"
          :y2="n * 100"
        />
        <text
          x="4"
          :y="n * 100 - 5"
        >
          {{ n * 5 }}
        </text>
      </template>
    </g>
  </svg>
</template>

<style scoped>
  .ef-mat-print {
    position: absolute;
    inset: 0;
    z-index: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }

  .ef-mat-print text {
    fill: rgb(207 232 214 / 0.6);
    font-family: var(--vp-font-family-base);
    font-size: 12px;
    font-weight: 500;
  }

  .ef-mat-guides {
    fill: none;
    stroke: rgb(207 232 214 / 0.22);
    stroke-width: 1;
  }

  .ef-mat-guides .is-strong {
    stroke: rgb(207 232 214 / 0.34);
  }

  .ef-mat-down line {
    stroke: rgb(207 232 214 / 0.5);
  }

  /* When the hero stacks, the numbers would sit by the text column, so only the top row stays. */
  @media (width < 1100px) {
    .ef-mat-down,
    .ef-mat-angle {
      display: none;
    }
  }
</style>
