<script setup lang="ts">
  import { useData, withBase } from 'vitepress';
  import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';

  import CopyCommand from './CopyCommand.vue';
  import MatPrint from './hero/MatPrint.vue';
  import {
    DURATION,
    TIMING,
    WIDTH,
    clamp,
    fontReady,
    lerp,
    takeIn,
    tapeEnd,
  } from './hero/moment.ts';
  import type { HeroIntro, Point } from './hero/moment.ts';
  import PatternSheet from './hero/PatternSheet.vue';
  import TapeMeasure from './hero/TapeMeasure.vue';
  import ThreadSpools from './hero/ThreadSpools.vue';
  import { HERO_PAW, VIEWBOX } from './tack/poses.ts';
  import Tack from './tack/Tack.vue';

  type Pin = 'unset' | 'fit';

  declare const __EDGEFIT_VERSION__: string;

  // The home page gives its hero text in the `intro` frontmatter. A `hero` key would also show the
  // default hero.
  const { frontmatter } = useData();
  const intro = computed(() => frontmatter.value.intro as HeroIntro | undefined);
  const primary = computed(() => intro.value?.actions.find(action => action.theme === 'brand'));
  const others = computed(
    () => intro.value?.actions.filter(action => action.theme !== 'brand') ?? [],
  );
  const version = __EDGEFIT_VERSION__;

  const hero = useTemplateRef<HTMLElement>('hero');
  const sheet = useTemplateRef<InstanceType<typeof PatternSheet>>('sheet');
  const tape = useTemplateRef<InstanceType<typeof TapeMeasure>>('tape');
  const tackBox = useTemplateRef<HTMLElement>('tackBox');

  const PIN_COUNT = 7;
  const pins = ref<Pin[]>(Array.from({ length: PIN_COUNT }, () => 'fit'));
  const pose = ref<'hero' | 'scan' | 'clean'>('hero');
  const fit = ref(true);
  const said = ref(true);
  const announce = ref('');
  const highlight = ref<string | undefined>(undefined);
  const saysAt = ref<Point | undefined>(undefined);
  // The tape and its chalk note are put away while Tack measures again, until the arm is back.
  const tapeAway = ref(false);

  const isExternal = (link: string): boolean => /^https?:/u.test(link);

  // Sizes the layout needs from Tack's drawing: its aspect and where its paw is.
  const tackStyle = {
    '--ef-tack-ratio': String(VIEWBOX.height / VIEWBOX.width),
    '--ef-paw-y': String(HERO_PAW.y / VIEWBOX.height),
  };

  let phone = false;
  let reduce = false;
  let rest: Point = { x: 0, y: 0 };
  let end: Point = { x: 0, y: 0 };
  let follow: Point | undefined;
  let frameId = 0;
  let followId = 0;
  let finished = false;
  let visible = true;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const cleanups: (() => void)[] = [];

  function fitWidth(): number {
    return phone ? WIDTH.fitPhone : WIDTH.fit;
  }

  function heroBox(): DOMRect {
    return hero.value?.getBoundingClientRect() ?? new DOMRect();
  }

  /** The point of Tack's paw that holds the tape, in pixels of the hero. */
  function paw(box: DOMRect): Point {
    const tack = tackBox.value?.getBoundingClientRect();
    if (tack === undefined) {
      return { x: 0, y: 0 };
    }
    const scale = tack.width / VIEWBOX.width;
    return {
      x: tack.left - box.left + HERO_PAW.x * scale,
      y: tack.top - box.top + HERO_PAW.y * scale,
    };
  }

  /** Where the tape rests at the current width of the word: its right end, or the hero's corner on a phone. */
  function restPoint(box: DOMRect): Point {
    if (phone) {
      return { x: box.width - 26, y: box.height - 24 };
    }
    const point = sheet.value?.restPoint() ?? { x: 0, y: 0 };
    return { x: Math.min(point.x - box.left - 4, box.width - 70), y: point.y - box.top + 8 };
  }

  function draw(to: Point): void {
    const box = heroBox();
    const result = tape.value?.draw(paw(box), to, phone);
    if (result !== undefined && !phone) {
      saysAt.value = { x: result.end.x - 40, y: result.end.y + 52 };
    }
  }

  function setPins(value: Pin, step: number): void {
    for (let index = 0; index < PIN_COUNT; index += 1) {
      const set = (): void => {
        pins.value = pins.value.map((pin, at) => (at === index ? value : pin));
      };
      if (step === 0) {
        set();
      } else {
        timers.push(setTimeout(set, index * step));
      }
    }
  }

  function settle(): void {
    sheet.value?.setWidth(fitWidth());
    rest = restPoint(heroBox());
    end = rest;
    draw(end);
  }

  function finish(stagger: boolean): void {
    document.documentElement.classList.remove('ef-intro');
    settle();
    fit.value = true;
    said.value = true;
    setPins('fit', stagger ? TIMING.pinStep : 0);
    finished = true;
  }

  /** The hero moment: measure, then take in. */
  function run(): void {
    const box = heroBox();
    const from = paw(box);
    const fitTo = fitWidth();
    sheet.value?.setWidth(fitTo);
    const restFit = restPoint(box);
    sheet.value?.setWidth(WIDTH.loose);
    const restLoose = restPoint(box);
    const past = { x: restLoose.x + 34, y: restLoose.y + 6 };
    const start = { x: from.x + 10, y: from.y };
    document.documentElement.classList.remove('ef-intro');
    const startedAt = performance.now();

    const step = (now: number): void => {
      const time = now - startedAt;
      const base = tapeEnd(time, start, past, restLoose);
      const amount = takeIn(time);
      if (time > TIMING.takeInStart) {
        sheet.value?.setWidth(lerp(WIDTH.loose, fitTo, amount));
      }
      end = {
        x: base.x + (restFit.x - restLoose.x) * amount,
        y: base.y + (restFit.y - restLoose.y) * amount,
      };
      draw(end);
      if (time < DURATION + 20) {
        frameId = requestAnimationFrame(step);
      } else {
        finish(true);
      }
    };
    frameId = requestAnimationFrame(step);
  }

  /** After the moment, the free end of the tape follows a fine pointer across the sheet. */
  function followPointer(): void {
    followId = 0;
    if (!finished || phone || !visible) {
      return;
    }
    const target = follow ?? rest;
    const next = { x: lerp(end.x, target.x, 0.14), y: lerp(end.y, target.y, 0.14) };
    if (Math.abs(next.x - end.x) > 0.3 || Math.abs(next.y - end.y) > 0.3) {
      end = next;
      draw(end);
      followId = requestAnimationFrame(followPointer);
    }
  }

  function onPointer(event: PointerEvent): void {
    if (!finished || phone || hero.value === null) {
      return;
    }
    const box = heroBox();
    const sheetBox = hero.value.querySelector('.ef-sheet')?.getBoundingClientRect();
    if (sheetBox === undefined) {
      return;
    }
    const inside =
      event.clientY > sheetBox.top + 40 &&
      event.clientY < sheetBox.bottom + 30 &&
      event.clientX > sheetBox.left &&
      event.clientX < sheetBox.right;
    const from = paw(box);
    follow = inside
      ? {
          x: clamp(event.clientX - box.left, from.x + 120, box.width - 70),
          y: clamp(event.clientY - box.top, sheetBox.top - box.top + 60, sheetBox.bottom - box.top),
        }
      : undefined;
    if (followId === 0) {
      followId = requestAnimationFrame(followPointer);
    }
  }

  /** Pressing Tack measures again: pins out, a scan, every pin green, then the tape and note. */
  function measureAgain(): void {
    if (!finished || pose.value !== 'hero') {
      return;
    }
    setPins('unset', 0);
    tapeAway.value = true;
    pose.value = 'scan';
    said.value = false;
    announce.value = 'Measuring again.';
    const wait = reduce ? 0 : 900;
    timers.push(
      setTimeout(() => {
        pose.value = 'clean';
        setPins('fit', reduce ? 0 : 90);
        announce.value = 'Measured. Nothing flagged.';
      }, wait),
      setTimeout(() => (pose.value = 'hero'), wait + 1400),
      setTimeout(() => {
        tapeAway.value = false;
        said.value = true;
      }, wait + 1680),
    );
  }

  onMounted(async () => {
    const phoneQuery = matchMedia('(width < 768px)');
    phone = phoneQuery.matches;
    reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animate = !reduce && document.visibilityState === 'visible';
    if (animate) {
      // The first frame already shows the loose word, so nothing jumps when the moment starts.
      fit.value = false;
      said.value = false;
      pins.value = pins.value.map(() => 'unset');
      sheet.value?.setWidth(WIDTH.loose);
    }
    await fontReady('900 196px "Anybody Variable"', 1500);
    sheet.value?.frame(phone, fitWidth());
    if (animate) {
      run();
    } else {
      finish(false);
    }

    let resizeId = 0;
    const onResize = (): void => {
      cancelAnimationFrame(resizeId);
      resizeId = requestAnimationFrame(() => {
        phone = phoneQuery.matches;
        sheet.value?.frame(phone, fitWidth());
        if (finished) {
          settle();
        }
      });
    };
    addEventListener('resize', onResize, { passive: true });
    addEventListener('pointermove', onPointer, { passive: true });
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
    });
    if (hero.value !== null) {
      observer.observe(hero.value);
    }
    cleanups.push(
      () => removeEventListener('resize', onResize),
      () => removeEventListener('pointermove', onPointer),
      () => observer.disconnect(),
      () => cancelAnimationFrame(resizeId),
    );
  });

  onBeforeUnmount(() => {
    cancelAnimationFrame(frameId);
    cancelAnimationFrame(followId);
    for (const timer of timers) {
      clearTimeout(timer);
    }
    for (const cleanup of cleanups) {
      cleanup();
    }
  });
</script>

<template>
  <section
    v-if="intro"
    ref="hero"
    class="ef-hero"
    :style="tackStyle"
    aria-labelledby="ef-hero-title"
  >
    <MatPrint />

    <div class="ef-hero-sheet">
      <PatternSheet
        ref="sheet"
        :version="version"
        :highlight="highlight"
        :fit="fit"
      />
    </div>

    <div class="ef-hero-props">
      <ThreadSpools @highlight="highlight = $event" />
    </div>

    <div
      ref="tackBox"
      class="ef-hero-tack"
    >
      <Tack
        :pose="pose"
        :pins="pins"
        label="Tack, the edgefit hedgehog. Press to measure again."
        @poke="measureAgain"
      />
    </div>

    <TapeMeasure
      ref="tape"
      :class="{ 'ef-hero-tape-away': tapeAway }"
    />

    <p
      class="ef-hero-says"
      :class="{ 'is-on': said }"
      :style="
        saysAt ? { '--ef-says-x': `${saysAt.x}px`, '--ef-says-y': `${saysAt.y}px` } : undefined
      "
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 40 30"
        class="ef-hero-tick"
      >
        <path d="M4,16 l10,10 l22,-24" />
      </svg>
      <span>Measured.</span>
      <span>Nothing flagged.</span>
    </p>

    <div class="ef-hero-copy">
      <h1
        id="ef-hero-title"
        class="ef-hero-title"
      >
        <span class="ef-visually-hidden">{{ intro.name }}: </span>{{ intro.text }}
      </h1>
      <div class="ef-hero-actions">
        <a
          v-if="primary"
          class="ef-label-button"
          :href="withBase(primary.link)"
        >
          <span>{{ primary.text }}</span>
        </a>
        <CopyCommand
          v-if="intro.command"
          :command="intro.command"
        />
      </div>
      <p class="ef-hero-slip">{{ intro.tagline }}</p>
      <ul class="ef-hero-links">
        <li
          v-for="action in others"
          :key="action.link"
        >
          <a
            class="ef-chalk-link"
            :href="isExternal(action.link) ? action.link : withBase(action.link)"
            :target="isExternal(action.link) ? '_blank' : undefined"
            :rel="isExternal(action.link) ? 'noreferrer' : undefined"
            >{{ action.text }}</a
          >
        </li>
      </ul>
    </div>

    <svg
      class="ef-hero-shears"
      viewBox="0 0 420 200"
      aria-hidden="true"
      focusable="false"
    >
      <g transform="rotate(-14 210 100)">
        <path
          d="M150,96 L410,70 L414,80 L154,112 Z"
          class="ef-blade"
        />
        <path
          d="M156,104 L408,76"
          class="ef-blade-shine"
        />
        <path
          d="M150,104 L392,124 L388,134 L148,118 Z"
          class="ef-blade ef-blade-back"
        />
        <circle
          cx="160"
          cy="106"
          r="9"
          class="ef-rivet"
        />
        <path
          d="M150,96 C120,70 60,58 30,72 C6,84 10,112 36,116 C70,122 110,110 150,104 Z"
          class="ef-handle"
        />
        <path
          d="M148,118 C120,140 90,170 56,172 C30,174 26,150 46,138 C74,122 110,118 148,112 Z"
          class="ef-handle"
        />
        <ellipse
          cx="54"
          cy="96"
          rx="20"
          ry="11"
          class="ef-handle-hole"
        />
        <ellipse
          cx="64"
          cy="154"
          rx="14"
          ry="9"
          class="ef-handle-hole"
        />
      </g>
    </svg>

    <span
      class="ef-visually-hidden"
      role="status"
      >{{ announce }}</span
    >
  </section>
</template>

<style scoped>
  /*
   * The hero lies on the mat. Wide screens: the sheet across the top, Tack overlapping its lower
   * left corner and holding the tape, the copy to Tack's right under the tape. Phones: the sheet,
   * then Tack on the right, then the copy, with the tape hanging down the right edge.
   */
  .ef-hero {
    --ef-tack-w: clamp(320px, 32vw, 500px);
    --ef-tack-h: calc(var(--ef-tack-w) * var(--ef-tack-ratio));
    --ef-tack-lift: 0.46;
    --ef-gutter: max(20px, 2.4vw);
    position: relative;
    isolation: isolate;
    display: grid;
    grid-template-columns:
      var(--ef-gutter) var(--ef-tack-w) minmax(0, 1fr)
      minmax(0, clamp(150px, 15vw, 230px)) var(--ef-gutter);
    grid-template-rows: auto auto;
    max-width: 1600px;
    margin: 0 auto;
    padding: 36px 0 96px;
    color: var(--ef-on-mat);
    overflow: clip;
  }

  .ef-hero-sheet {
    position: relative;
    z-index: 2;
    grid-row: 1;
    grid-column: 2 / 5;
    justify-self: center;
    width: min(100%, 1220px);
    aspect-ratio: 1200 / 320;
    rotate: -1.2deg;
  }

  .ef-hero-props {
    position: relative;
    z-index: 3;
    grid-row: 2;
    grid-column: 4;
    align-self: start;
    width: 100%;
    margin-top: calc(var(--ef-tack-h) * 0.2 + 72px);
  }

  .ef-hero-tack {
    position: relative;
    z-index: 6;
    grid-row: 2;
    grid-column: 2;
    align-self: start;
    width: var(--ef-tack-w);
    margin-top: calc(var(--ef-tack-h) * var(--ef-tack-lift) * -1);
  }

  .ef-hero-copy {
    position: relative;
    z-index: 7;
    grid-row: 2;
    grid-column: 3;
    max-width: 760px;
    padding: calc(var(--ef-tack-h) * (var(--ef-paw-y) - var(--ef-tack-lift)) + 72px) 0 0 12px;
  }

  .ef-hero-title {
    max-width: 18ch;
    margin: 0;
    color: var(--ef-chalk);
    font-family: var(--ef-font-display);
    font-size: clamp(42px, 3.9vw, 62px);
    font-weight: 850;
    font-stretch: 88%;
    letter-spacing: -0.015em;
    line-height: 0.98;
    text-wrap: balance;
  }

  .ef-hero-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 14px 18px;
    margin-top: 28px;
  }

  /* The primary action is a woven tape label with a stitched edge. */
  .ef-label-button {
    --ef-focus: var(--ef-chalk);
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 56px;
    padding: 0 34px;
    border-radius: 3px;
    background: var(--ef-tape);
    box-shadow:
      0 1px 0 rgb(0 0 0 / 0.12),
      0 8px 18px -6px rgb(5 30 18 / 0.55);
    color: var(--ef-ink);
    font-family: var(--ef-font-display);
    font-size: 19px;
    font-weight: 800;
    font-stretch: 104%;
    text-decoration: none;
    transition:
      translate var(--ef-dur-fast) var(--ef-ease-out),
      box-shadow var(--ef-dur) var(--ef-ease-out),
      scale var(--ef-dur-press) var(--ef-ease-out);
  }

  .ef-label-button::before {
    content: '';
    position: absolute;
    inset: 6px 12px;
    border: 2px dashed rgb(20 32 43 / 0.55);
    border-radius: 2px;
    pointer-events: none;
  }

  .ef-label-button::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 3px;
    background: linear-gradient(
      90deg,
      rgb(120 84 0 / 0.32) 0 7px,
      transparent 7px calc(100% - 7px),
      rgb(120 84 0 / 0.32) calc(100% - 7px)
    );
    pointer-events: none;
  }

  .ef-label-button span {
    position: relative;
  }

  @media (hover: hover) and (pointer: fine) {
    .ef-label-button:hover {
      box-shadow:
        0 1px 0 rgb(0 0 0 / 0.12),
        0 14px 22px -8px rgb(5 30 18 / 0.6);
    }
  }

  @media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
    .ef-label-button:hover {
      translate: 0 -2px;
    }
  }

  .ef-label-button:active {
    translate: 0 0;
    scale: 0.97;
  }

  /* The tagline is more than two lines, so it is printed on a pinned slip of tissue. */
  .ef-hero-slip {
    position: relative;
    max-width: 62ch;
    margin: 30px 0 0;
    padding: 18px 22px 18px 24px;
    border-radius: var(--ef-radius-paper);
    background: var(--ef-tissue);
    box-shadow: var(--ef-shadow-paper);
    color: var(--ef-ink);
    font-size: 17px;
    line-height: 1.6;
    rotate: -0.4deg;
  }

  .ef-hero-slip::before {
    content: '';
    position: absolute;
    top: -6px;
    left: 20px;
    width: 14px;
    height: 14px;
    border: 2px solid var(--ef-ink);
    border-radius: 50%;
    background: radial-gradient(circle at 35% 32%, rgb(255 255 255 / 0.85) 0 18%, transparent 22%)
      var(--ef-thread);
    box-shadow: 1px 2px 0 rgb(5 30 18 / 0.3);
  }

  .ef-hero-links {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 26px;
    margin: 18px 0 0;
    padding: 0;
    list-style: none;
  }

  .ef-chalk-link {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: var(--ef-chalk);
    font-size: 17px;
    font-weight: 500;
    text-decoration: underline;
    text-decoration-color: rgb(244 247 242 / 0.45);
    text-decoration-thickness: 2px;
    text-underline-offset: 6px;
    transition: text-decoration-color var(--ef-dur-fast) var(--ef-ease-out);
  }

  @media (hover: hover) and (pointer: fine) {
    .ef-chalk-link:hover {
      text-decoration-color: var(--ef-tape);
    }
  }

  /* The chalk note at the end of the tape. */
  /* Placed with translate, so following the pointer moves no layout. */
  .ef-hero-says {
    position: absolute;
    z-index: 8;
    top: 0;
    left: 0;
    display: grid;
    justify-items: end;
    width: max-content;
    margin: 0;
    color: var(--ef-chalk);
    font-family: var(--ef-font-chalk);
    font-size: 24px;
    font-weight: 700;
    line-height: 1.15;
    text-align: right;
    translate: calc(var(--ef-says-x, 0px) - 100%) var(--ef-says-y, 0px);
    opacity: 0;
    transition: opacity var(--ef-dur) var(--ef-ease-out);
    pointer-events: none;
  }

  .ef-hero-says.is-on {
    opacity: 1;
  }

  /* While Tack measures again, the long tape is put away: Tack works with the tape round the neck. */
  .ef-tape.is-drawn.ef-hero-tape-away {
    opacity: 0;
    transition: opacity var(--ef-dur-fast) var(--ef-ease-out);
  }

  .ef-hero-tick {
    width: 40px;
    height: 30px;
    margin-bottom: 2px;
  }

  .ef-hero-tick path {
    fill: none;
    stroke: var(--ef-chalk);
    stroke-width: 4.5;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-dasharray: 50;
    stroke-dashoffset: 50;
    transition: stroke-dashoffset 320ms var(--ef-ease-out);
  }

  .is-on .ef-hero-tick path {
    stroke-dashoffset: 0;
  }

  .ef-hero-shears {
    position: absolute;
    right: -86px;
    bottom: -40px;
    z-index: 4;
    width: clamp(260px, 24vw, 380px);
    filter: drop-shadow(0 10px 8px rgb(5 30 18 / 0.45));
    pointer-events: none;
  }

  .ef-blade {
    fill: #dde3e7;
    stroke: var(--ef-ink);
    stroke-width: 3;
    stroke-linejoin: round;
  }

  .ef-blade-back {
    fill: #b9c2c8;
  }

  .ef-blade-shine {
    stroke: #fff;
    stroke-width: 2;
    opacity: 0.8;
  }

  .ef-rivet {
    fill: #9aa3aa;
    stroke: var(--ef-ink);
    stroke-width: 3;
  }

  .ef-handle {
    fill: #20272b;
    stroke: var(--ef-ink);
    stroke-width: 3;
  }

  .ef-handle-hole {
    fill: var(--ef-mat-ground);
    stroke: var(--ef-ink);
    stroke-width: 2;
  }

  /* Tablets: the hero stacks. */
  @media (width < 1100px) {
    .ef-hero {
      --ef-tack-w: clamp(220px, 34vw, 330px);
      grid-template-columns: var(--ef-gutter) minmax(0, 1fr) 72px;
      grid-template-rows: auto auto auto;
      padding-bottom: 56px;
    }

    .ef-hero-sheet {
      grid-column: 1 / -1;
      width: 100%;
      aspect-ratio: 1000 / 300;
      rotate: -2.5deg;
    }

    .ef-hero-sheet :deep(.ef-sheet-extra) {
      display: none;
    }

    .ef-hero-props,
    .ef-hero-shears {
      display: none;
    }

    .ef-hero-tack {
      grid-row: 2;
      grid-column: 2;
      justify-self: end;
      margin-top: calc(var(--ef-tack-h) * -0.22);
      margin-right: 8%;
    }

    .ef-hero-says {
      position: relative;
      top: auto;
      left: auto;
      grid-row: 2;
      grid-column: 2;
      align-self: center;
      justify-self: start;
      max-width: 40%;
      margin-left: 2%;
      font-size: 21px;
      translate: 0 0;
    }

    .ef-hero-copy {
      grid-row: 3;
      grid-column: 2;
      max-width: 640px;
      padding: 8px 0 0;
    }

    .ef-hero-title {
      max-width: 16ch;
      font-size: clamp(38px, 6.2vw, 58px);
    }
  }

  /* Phones: one column beside the tape lane on the right. */
  @media (width < 768px) {
    .ef-hero {
      --ef-tack-w: min(44vw, 220px);
      grid-template-columns: 20px minmax(0, 1fr) 52px;
      padding-top: 20px;
    }

    .ef-hero-tack {
      margin-right: 4%;
    }

    /* The note keeps 14px clear of Tack's quills. */
    .ef-hero-says {
      max-width: calc(96% - var(--ef-tack-w) - 14px);
      margin-left: 0;
      font-size: 18px;
    }

    .ef-hero-title {
      font-size: clamp(34px, 9.6vw, 42px);
    }

    .ef-hero-actions {
      display: grid;
      gap: 12px;
      margin-top: 24px;
    }

    .ef-label-button {
      width: 100%;
    }

    .ef-hero-actions :deep(.ef-command) {
      padding-left: 32px;
    }

    .ef-hero-actions :deep(.ef-command-text),
    .ef-hero-actions :deep(.ef-command-prompt) {
      font-size: 14px;
    }

    .ef-hero-slip {
      margin-top: 24px;
      padding: 16px 18px;
      font-size: 16.5px;
    }
  }
</style>

<style>
  /*
   * Before the first paint, a script in the page head adds `ef-intro` when motion is allowed. The
   * word stays hidden until the hero moment starts, so the fallback font and the change of width
   * are never seen.
   */
  html.ef-intro .ef-wm-letters,
  html.ef-intro .ef-hero-says.ef-hero-says {
    opacity: 0;
  }

  /* The pins start unset, as they are when the moment begins. */
  html.ef-intro .ef-hero-tack .tk-pin {
    --pc: #eef1ec !important;
  }

  .ef-wm-letters {
    transition: opacity 160ms var(--ef-ease-out);
  }
</style>
