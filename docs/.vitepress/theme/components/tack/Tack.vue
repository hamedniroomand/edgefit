<script setup lang="ts">
  import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

  import { watchPointer, watchVisible } from './gaze.ts';
  import type { PointerState } from './gaze.ts';
  import { EYES, PIN_COLORS, PIN_COUNT, POSES, VIEWBOX } from './poses.ts';
  import type { Pin, Pose } from './poses.ts';

  import './tack.css';

  const props = withDefaults(
    defineProps<{
      pose?: Pose;
      pins?: readonly Pin[];
      follow?: boolean;
      label?: string;
    }>(),
    { pose: 'idle', pins: undefined, follow: true, label: undefined },
  );

  const emit = defineEmits<{ poke: [] }>();

  const root = ref<HTMLElement>();
  const svg = ref<SVGSVGElement>();
  const look = ref<SVGGElement>();
  const irisNear = ref<SVGUseElement>();
  const irisFar = ref<SVGUseElement>();

  // react() plays a short sequence over the given pose; `override` holds its current step.
  const override = ref<Pose>();
  const measured = ref(0);
  const blinking = ref(false);
  const wobble = ref(false);
  const alive = ref(false);
  const previous = ref<Pose>();
  const slept = ref(props.pose === 'sleep');
  const changed = ref<readonly number[]>([]);

  const current = computed<Pose>(() => override.value ?? props.pose);
  const shape = computed(() => POSES[current.value]);

  const pins = computed<readonly Pin[]>(() => {
    if (override.value === 'scan') {
      return Array.from({ length: PIN_COUNT }, (_, index) =>
        index < measured.value ? 'fit' : 'unset',
      );
    }
    if (override.value !== undefined) {
      return shape.value.pins;
    }
    const given = props.pins ?? shape.value.pins;
    return Array.from({ length: PIN_COUNT }, (_, index) => given[index] ?? 'unset');
  });

  const pinStyles = computed(() => pins.value.map(pin => ({ '--pc': PIN_COLORS[pin] })));

  // Props of the pose before the change stay for one transition, so they can fade out.
  const backProps = computed(() => {
    const now = shape.value.back;
    const before = previous.value === undefined ? [] : POSES[previous.value].back;
    return [...new Set([...now, ...before])].map(id => ({ id, out: !now.includes(id) }));
  });
  const midProps = computed(() => {
    const now = shape.value.mid;
    const before = previous.value === undefined ? [] : POSES[previous.value].mid;
    return [...new Set([...now, ...before])].map(id => ({ id, out: !now.includes(id) }));
  });

  const shift = (y: number): { transform: string } => ({ transform: `translate(0px,${y}px)` });
  const lid = (y: number): Record<string, string> => ({ '--lid': `${y}px` });
  const about = (angle: number): string =>
    `translate(${EYES.neck.x}px,${EYES.neck.y}px) rotate(${Math.round(angle * 100) / 100}deg) translate(${-EYES.neck.x}px,${-EYES.neck.y}px)`;
  const irisAt = (x: number, y: number, scale: number): string =>
    `translate(${Math.round(x * scale * 100) / 100}px,${Math.round(y * scale * 100) / 100}px)`;

  const headStyle = computed(() => ({
    transform: shape.value.head === 0 ? '' : about(shape.value.head),
  }));
  const irisNearStyle = computed(() => ({
    transform: irisAt(shape.value.look.x, shape.value.look.y, 1),
  }));
  const irisFarStyle = computed(() => ({
    transform: irisAt(shape.value.look.x, shape.value.look.y, 0.72),
  }));
  const closedEyes = computed(() =>
    shape.value.eyes === 'happy' ? '#tk-eyes-happy' : '#tk-eyes-shut',
  );
  const ballLid = computed(() => shift(wobble.value ? -8 : 0));

  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (callback: () => void, delay: number): void => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      callback();
    }, delay);
    timers.add(timer);
  };

  let reduced = false;
  let inView = false;
  let box: DOMRect | undefined;
  let last: PointerState = { x: 0, y: 0, active: false };
  let stopPointer: (() => void) | undefined;
  let stopVisible: (() => void) | undefined;
  let blinkTimer: ReturnType<typeof setTimeout> | undefined;
  let motion: MediaQueryList | undefined;
  let reactTimers: ReturnType<typeof setTimeout>[] = [];

  function measure(): void {
    box = svg.value?.getBoundingClientRect();
  }

  // Eyes and, a little, the head turn to the pointer. The pose decides how much: a Tack at work
  // keeps its eyes on the work.
  function applyGaze(pointer: Readonly<PointerState>): void {
    last = { ...pointer };
    const pose = shape.value;
    const weight = props.follow ? pose.follow : 0;
    let x = pose.look.x;
    let y = pose.look.y;
    let tilt = 0;
    if (pointer.active && weight > 0 && box !== undefined && box.width > 0) {
      const scale = box.width / VIEWBOX.width;
      const dx = pointer.x - (box.left + 268 * scale);
      const dy = pointer.y - (box.top + 150 * scale);
      const distance = Math.hypot(dx, dy) || 1;
      const reach = Math.min(1, distance / (box.width * 0.9));
      x = x * (1 - weight) + (dx / distance) * 4.4 * reach * weight;
      y = y * (1 - weight) + (dy / distance) * 4.8 * reach * weight;
      // Under reduced motion only the eyes follow; the head stays still.
      tilt = reduced ? 0 : Math.max(-5, Math.min(5, (dy / distance) * 6 * reach)) * weight;
    }
    if (irisNear.value !== undefined) {
      irisNear.value.style.transform = irisAt(x, y, 1);
    }
    if (irisFar.value !== undefined) {
      irisFar.value.style.transform = irisAt(x, y, 0.72);
    }
    if (look.value !== undefined) {
      look.value.style.transform = tilt === 0 ? '' : about(tilt);
    }
  }

  function blink(): void {
    if (shape.value.eyes !== 'open' || shape.value.ball) {
      return;
    }
    blinking.value = true;
    later(() => {
      blinking.value = false;
    }, 90);
  }

  function nudge(): void {
    if (reduced) {
      return;
    }
    wobble.value = false;
    requestAnimationFrame(() => {
      wobble.value = true;
      later(() => {
        wobble.value = false;
      }, 760);
    });
    blink();
  }

  function scheduleBlink(): void {
    clearTimeout(blinkTimer);
    blinkTimer = undefined;
    if (!alive.value) {
      return;
    }
    blinkTimer = setTimeout(
      () => {
        blink();
        scheduleBlink();
      },
      2600 + Math.random() * 3200,
    );
  }

  function refresh(): void {
    const running = inView && !reduced && document.visibilityState === 'visible';
    if (running !== alive.value) {
      alive.value = running;
      scheduleBlink();
    }
    const tracking = inView && props.follow;
    if (tracking && stopPointer === undefined) {
      stopPointer = watchPointer({ measure, update: applyGaze });
    } else if (!tracking && stopPointer !== undefined) {
      stopPointer();
      stopPointer = undefined;
    }
  }

  function clearReact(): void {
    for (const timer of reactTimers) {
      clearTimeout(timer);
    }
    reactTimers = [];
  }

  // Measure again: the first pins turn green one by one, then a clean fitting, then back.
  function react(): void {
    clearReact();
    measured.value = 0;
    override.value = 'scan';
    const step = reduced ? 0 : 80;
    for (let index = 1; index <= PIN_COUNT; index += 1) {
      reactTimers.push(
        setTimeout(
          () => {
            measured.value = index;
          },
          60 + index * step,
        ),
      );
    }
    reactTimers.push(
      setTimeout(() => {
        override.value = 'clean';
      }, 680),
      setTimeout(() => {
        override.value = undefined;
        reactTimers = [];
      }, 1400),
    );
  }

  // A press gives feedback (pins shake, a blink) and tells the parent, which decides what the
  // press means: the hero plays its own run, other parents can call react().
  function poke(): void {
    emit('poke');
    nudge();
  }

  function onMotion(): void {
    reduced = motion?.matches ?? false;
    refresh();
  }

  watch(current, (next, before) => {
    if (next === 'sleep') {
      slept.value = true;
    }
    previous.value = before;
    later(() => {
      if (previous.value === before) {
        previous.value = undefined;
      }
    }, 420);
  });

  // A pin that changes colour gives a small shake, as if it was just pushed in.
  watch(pins, (next, before) => {
    if (reduced) {
      return;
    }
    changed.value = next.flatMap((pin, index) => (pin === before[index] ? [] : [index]));
    later(() => {
      changed.value = [];
    }, 520);
  });

  watch(shape, () => applyGaze(last), { flush: 'post' });
  watch(() => props.follow, refresh);

  onMounted(() => {
    motion = matchMedia('(prefers-reduced-motion: reduce)');
    reduced = motion.matches;
    motion.addEventListener('change', onMotion);
    document.addEventListener('visibilitychange', refresh);
    if (root.value !== undefined) {
      stopVisible = watchVisible(root.value, visible => {
        inView = visible;
        refresh();
      });
    }
  });

  onBeforeUnmount(() => {
    motion?.removeEventListener('change', onMotion);
    document.removeEventListener('visibilitychange', refresh);
    stopVisible?.();
    stopPointer?.();
    clearTimeout(blinkTimer);
    clearReact();
    for (const timer of timers) {
      clearTimeout(timer);
    }
    timers.clear();
  });

  defineExpose({ react, blink, nudge });
</script>

<template>
  <component
    :is="label === undefined ? 'span' : 'button'"
    ref="root"
    class="tk"
    :class="{
      'is-alive': alive,
      'is-blink': blinking,
      'is-wobble': wobble,
      'is-button': label !== undefined,
    }"
    :type="label === undefined ? undefined : 'button'"
    :aria-label="label"
    :aria-hidden="label === undefined ? 'true' : undefined"
    :data-pose="current"
    @click="label === undefined ? undefined : poke()"
    @pointerenter="nudge"
  >
    <svg
      ref="svg"
      class="tk-svg"
      :viewBox="`0 0 ${VIEWBOX.width} ${VIEWBOX.height}`"
      aria-hidden="true"
      focusable="false"
    >
      <use
        href="#tk-shadow"
        class="tk-j tk-shd"
        :style="{ transform: shape.shadow }"
      />
      <use
        v-for="item in backProps"
        :key="item.id"
        :href="`#${item.id}`"
        class="tk-prop"
        :class="{ 'is-out': item.out }"
      />
      <g
        class="tk-fig"
        :class="{ 'is-out': shape.ball }"
      >
        <use
          href="#tk-foot-f"
          class="tk-j"
          :style="{ transform: shape.footFar }"
        />
        <use
          href="#tk-foot-n"
          class="tk-j"
          :style="{ transform: shape.footNear }"
        />
        <g
          class="tk-j"
          :style="{ transform: shape.root }"
        >
          <g
            class="tk-j"
            :style="{ transform: shape.far[0] }"
          >
            <use href="#tk-ua-f" />
            <g
              class="tk-j"
              :style="{ transform: shape.far[1] }"
            >
              <g class="tk-wave">
                <use href="#tk-fa-f" />
                <use
                  class="tk-j"
                  :href="shape.farPaw"
                  :style="{ transform: shape.far[2] }"
                />
              </g>
            </g>
          </g>
          <g class="tk-up">
            <g
              class="tk-j"
              :style="{ transform: shape.sp1 }"
            >
              <use href="#tk-sp1" />
              <g class="tk-pins">
                <g
                  v-for="(style, index) in pinStyles"
                  :key="index"
                  class="tk-pin"
                  :class="{ 'is-set': changed.includes(index) }"
                  :style="style"
                >
                  <use href="#tk-pin" />
                </g>
              </g>
            </g>
            <use
              href="#tk-sp2"
              class="tk-j"
              :style="{ transform: shape.sp2 }"
            />
            <use href="#tk-body" />
            <use href="#tk-tape" />
            <g
              class="tk-j"
              :style="headStyle"
            >
              <g
                ref="look"
                class="tk-look"
              >
                <use href="#tk-head" />
                <g
                  clip-path="url(#tk-cn)"
                  transform="translate(246 155)"
                >
                  <use
                    ref="irisNear"
                    href="#tk-iris-n"
                    class="tk-iris"
                    :style="irisNearStyle"
                  />
                  <use
                    href="#tk-lid-n"
                    class="tk-lid tk-ln"
                    :style="lid(shape.lidNear)"
                  />
                  <use
                    href="#tk-low-n"
                    class="tk-j"
                    :style="shift(shape.lowNear)"
                  />
                </g>
                <g
                  clip-path="url(#tk-cr)"
                  transform="translate(293 143)"
                >
                  <use
                    ref="irisFar"
                    href="#tk-iris-f"
                    class="tk-iris"
                    :style="irisFarStyle"
                  />
                  <use
                    href="#tk-lid-f"
                    class="tk-lid tk-lf"
                    :style="lid(shape.lidFar)"
                  />
                  <use
                    href="#tk-low-f"
                    class="tk-j"
                    :style="shift(shape.lowFar)"
                  />
                </g>
                <use
                  v-if="shape.eyes === 'open'"
                  href="#tk-eyes"
                />
                <use
                  v-else
                  :href="closedEyes"
                />
                <use
                  href="#tk-brow-n"
                  class="tk-j"
                  :style="{ transform: shape.browNear }"
                />
                <use
                  href="#tk-brow-f"
                  class="tk-j"
                  :style="{ transform: shape.browFar }"
                />
                <use :href="shape.mouth" />
                <use
                  href="#tk-glasses"
                  class="tk-j"
                  :style="{ transform: shape.glasses }"
                />
              </g>
            </g>
            <use
              v-for="item in midProps"
              :key="item.id"
              :href="`#${item.id}`"
              class="tk-prop"
              :class="{ 'is-out': item.out }"
            />
            <g
              class="tk-j"
              :style="{ transform: shape.near[0] }"
            >
              <use href="#tk-ua-n" />
              <g
                class="tk-j"
                :style="{ transform: shape.near[1] }"
              >
                <use href="#tk-fa-n" />
                <use
                  class="tk-j"
                  :href="shape.nearPaw"
                  :style="{ transform: shape.near[2] }"
                />
              </g>
            </g>
            <use href="#tk-shoulder" />
          </g>
        </g>
      </g>
      <g
        v-if="slept"
        class="tk-ball"
        :class="{ 'is-out': !shape.ball }"
      >
        <use href="#tk-ball-back" />
        <g class="tk-pins tk-bpins">
          <g
            v-for="(style, index) in pinStyles"
            :key="index"
            class="tk-pin"
            :style="style"
          >
            <use href="#tk-pin" />
          </g>
        </g>
        <use href="#tk-ball-face" />
        <g
          clip-path="url(#tk-cz)"
          transform="translate(250 346)"
        >
          <use href="#tk-ball-iris" />
          <use
            href="#tk-ball-lid"
            class="tk-j"
            :style="ballLid"
          />
        </g>
        <use href="#tk-ball-front" />
      </g>
    </svg>
  </component>
</template>
