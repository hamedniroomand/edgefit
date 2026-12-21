// Timing and geometry for the hero moment: the tape unrolls past the loose wordmark, springs back
// to its end, then the wordmark is taken in to fit and the pins turn green.

export interface Point {
  x: number;
  y: number;
}

/** The `intro` frontmatter of the home page. */
export interface HeroIntro {
  name: string;
  text: string;
  tagline: string;
  command?: string;
  actions: { theme: string; text: string; link: string }[];
}

/** The phases of the moment, in milliseconds from its start. */
export const TIMING = {
  reveal: 160,
  unroll: 700,
  snap: 380,
  takeInStart: 900,
  takeIn: 620,
  pinStep: 70,
} as const;

/** Anybody's width axis: the wordmark starts loose and is taken in to fit the sheet. */
export const WIDTH = { loose: 150, fit: 108, fitPhone: 96 } as const;

export function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** The strong ease-out the site uses for things that arrive: cubic-bezier(0.23, 1, 0.32, 1) is close to this quint. */
export function easeOut(amount: number): number {
  return 1 - (1 - amount) ** 5;
}

/** For something that is already on screen and changes shape. */
export function easeInOut(amount: number): number {
  return amount < 0.5 ? 16 * amount ** 5 : 1 - (-2 * amount + 2) ** 5 / 2;
}

/** A damped spring from 0 to 1 that overshoots once, like a tape that snaps back to its end. */
export function spring(amount: number): number {
  return 1 - Math.exp(-6 * amount) * Math.cos(9 * amount);
}

/** Where the free end of the tape is at a time in the moment, before the take-in moves it. */
export function tapeEnd(time: number, from: Point, past: Point, rest: Point): Point {
  if (time < TIMING.unroll) {
    const amount = easeOut(time / TIMING.unroll);
    return { x: lerp(from.x, past.x, amount), y: lerp(from.y, past.y, amount) };
  }
  if (time < TIMING.unroll + TIMING.snap) {
    const amount = spring((time - TIMING.unroll) / TIMING.snap);
    return { x: lerp(past.x, rest.x, amount), y: lerp(past.y, rest.y, amount) };
  }
  return rest;
}

/** How far the take-in has gone, from 0 to 1, at a time in the moment. */
export function takeIn(time: number): number {
  return easeInOut(clamp((time - TIMING.takeInStart) / TIMING.takeIn, 0, 1));
}

/** The moment ends when the take-in has finished. */
export const DURATION = TIMING.takeInStart + TIMING.takeIn;

/**
 * The path of the tape from the paw to its free end. On a wide screen it sags a little between the
 * two points. On a phone it hangs from the paw and runs down the right edge.
 */
export function tapePath(from: Point, to: Point, hanging: boolean): string {
  if (hanging) {
    const drop = Math.min(70, Math.max(0, to.y - from.y));
    return `M${from.x},${from.y} C${from.x + 26},${from.y + 18} ${to.x},${from.y + 10} ${to.x},${from.y + drop} L${to.x},${to.y}`;
  }
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const sag = Math.min(22, Math.hypot(dx, dy) * 0.022);
  return `M${from.x},${from.y} C${from.x + dx * 0.3},${from.y + dy * 0.3 + sag} ${from.x + dx * 0.7},${from.y + dy * 0.7 + sag * 0.9} ${to.x},${to.y}`;
}

/** Resolves when a font has loaded, or after `ms` milliseconds, whichever comes first. */
export async function fontReady(spec: string, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>(resolve => {
    timer = setTimeout(resolve, ms);
  });
  try {
    await Promise.race([document.fonts.load(spec), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
