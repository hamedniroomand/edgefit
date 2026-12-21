import {
  ARM_FAR,
  ARM_NEAR,
  BROW_FAR,
  BROW_NEAR,
  GLASSES,
  NECK,
  ROOT,
  SHOULDER_FAR,
  SHOULDER_NEAR,
  SPINES,
  TOE_FAR,
  TOE_NEAR,
  about,
  arm,
  bones,
  grow,
  round,
  solve,
  toBody,
  widen,
} from './rig.ts';
import type { ArmSpec, Bones, Pair, Point, Stance } from './rig.ts';

// Tack's pose table. A pose is data: per-part rotations and offsets, symbol swaps, the default
// pins and the face. Arms are given as the point the paw must reach, and a two-bone solver turns
// that into shoulder, elbow and wrist angles, so a paw lands exactly on a prop or on HERO_PAW.

export type Pin = 'unset' | 'fit' | 'unsupported' | 'mismatch' | 'unknown';

export type { Point } from './rig.ts';

type Mouth = CalmMouth | BusyMouth;
type CalmMouth = 'smile' | 'content' | 'flat' | 'open' | 'peer';
type BusyMouth = 'worry' | 'smirk' | 'tongue' | 'press';
type Eyes = 'open' | 'happy' | 'shut';

interface PoseSpec extends Stance {
  head: number;
  bristle: number;
  near: ArmSpec;
  far: ArmSpec;
  feet: Pair;
  eyes: Eyes;
  // Upper lids, then lower lids, near eye first: how far each one closes.
  lids: readonly [number, number, number, number];
  // Near brow lift and turn, then far brow lift and turn.
  brows: readonly [number, number, number, number];
  mouth: Mouth;
  look: Point;
  follow: number;
  glassesUp: boolean;
  props: readonly string[];
  pins: readonly Pin[];
  ball: boolean;
}

export interface ResolvedPose {
  root: string;
  head: number;
  sp1: string;
  sp2: string;
  shadow: string;
  near: Bones;
  far: Bones;
  nearPaw: string;
  farPaw: string;
  footNear: string;
  footFar: string;
  eyes: Eyes;
  lidNear: number;
  lidFar: number;
  lowNear: number;
  lowFar: number;
  browNear: string;
  browFar: string;
  mouth: string;
  glasses: string;
  look: Point;
  follow: number;
  back: readonly string[];
  mid: readonly string[];
  pins: readonly Pin[];
  ball: boolean;
}

export const VIEWBOX = { width: 420, height: 420 } as const;

// Where the far paw holds the long tape in the `hero` pose, in viewBox units. Draw the tape from
// this point, behind Tack: the fist closes over its end.
export const HERO_PAW: Point = { x: 352, y: 222 };

export const PIN_COLORS: Record<Pin, string> = {
  unset: '#EEF1EC',
  fit: '#2FB45C',
  unsupported: '#E5483E',
  mismatch: '#4F8DE8',
  unknown: '#9AA3A8',
};

export const PIN_COUNT = 7;

// The eye centres and the neck, for the gaze in Tack.vue.
export const EYES = { near: { x: 246, y: 155 }, far: { x: 293, y: 143 }, neck: NECK } as const;

const FIT: readonly Pin[] = Array.from({ length: PIN_COUNT }, () => 'fit');
const withPin = (at: number, pin: Pin): readonly Pin[] =>
  FIT.map((item, index) => (index === at ? pin : item));

const BASE: PoseSpec = {
  lean: 0,
  shift: 0,
  lift: 0,
  stretch: 1,
  head: 0,
  bristle: 0,
  near: arm({ x: 196, y: 330 }, 'open', -1, -8),
  far: arm({ x: 284, y: 320 }, 'open'),
  feet: [0, 0],
  eyes: 'open',
  lids: [2, 1, 6, 6],
  brows: [0, 0, 0, 0],
  mouth: 'smile',
  look: { x: 3.2, y: 1 },
  follow: 1,
  glassesUp: false,
  props: [],
  pins: Array.from({ length: PIN_COUNT }, () => 'unset'),
  ball: false,
};

// Each pose changes only what differs from BASE. `follow` is how much the pointer pulls the eyes
// away from the work in front of Tack.
const SPECS = {
  idle: { lean: -2, head: 3, feet: [-12, 0] },
  scan: {
    lean: 8,
    stretch: 0.985,
    head: 6,
    near: arm({ x: 258, y: 292 }, 'grip', -1, -70),
    far: arm({ x: 340, y: 292 }, 'grip', 1, -60),
    lids: [2, 0, 3, 3],
    brows: [3, 8, 3, -6],
    mouth: 'tongue',
    look: { x: 4, y: 4 },
    follow: 0.3,
    props: ['tk-p-scan'],
    pins: ['fit', 'fit', 'fit', 'unset', 'unset', 'unset', 'unset'],
  },
  clean: {
    lean: -3,
    lift: -6,
    stretch: 1.035,
    head: -10,
    near: arm({ x: 248, y: 268 }, 'grip', -1, -80),
    far: arm({ x: 338, y: 260 }, 'grip', -1, -80),
    feet: [-8, -8],
    eyes: 'happy',
    brows: [-6, -4, -6, 4],
    mouth: 'content',
    follow: 0,
    props: ['tk-p-clean'],
    pins: FIT,
  },
  unsupported: {
    lean: -2,
    shift: 12,
    stretch: 0.96,
    head: -5,
    bristle: 1,
    near: arm({ x: 222, y: 248 }, 'spread', -1, 14),
    far: arm({ x: 298, y: 240 }, 'spread', -1, 14),
    lids: [-8, -8, 4, 4],
    brows: [-4, -16, -4, 16],
    mouth: 'worry',
    look: { x: 5, y: 4 },
    follow: 0.4,
    props: ['tk-p-seam'],
    pins: withPin(2, 'unsupported'),
  },
  mocked: {
    lean: 2,
    head: -6,
    far: arm({ x: 344, y: 216 }, 'pinch', -1, -20, 'world'),
    lids: [6, 4, 4, 4],
    brows: [4, 6, -6, -6],
    mouth: 'smirk',
    look: { x: 3, y: -4 },
    follow: 0.3,
    props: ['tk-p-strip'],
    pins: withPin(4, 'unsupported'),
  },
  mismatch: {
    lean: 6,
    head: 6,
    near: arm({ x: 314, y: 290 }, 'chalk', 1, -40, 'world'),
    far: arm({ x: 304, y: 252 }, 'grip', 1, -30, 'world'),
    lids: [2, 2, 2, 2],
    brows: [3, 6, 2, -6],
    mouth: 'press',
    look: { x: 5, y: 5 },
    follow: 0.25,
    props: ['tk-p-takein'],
    pins: withPin(3, 'mismatch'),
  },
  unknown: {
    lean: 16,
    stretch: 0.98,
    head: 6,
    near: arm({ x: 222, y: 350 }, 'open', -1, -30),
    far: arm({ x: 392, y: 322 }, 'pinch', -1, -30, 'world'),
    lids: [4, 2, -6, -5],
    brows: [5, 8, -7, -8],
    mouth: 'peer',
    look: { x: 4, y: 5 },
    follow: 0.25,
    glassesUp: true,
    props: ['tk-p-fold'],
    pins: withPin(5, 'unknown'),
  },
  sleep: { follow: 0, props: ['tk-p-spool'], ball: true },
  hero: {
    lean: -2,
    head: -4,
    far: arm(HERO_PAW, 'grip', -1, -10, 'world'),
    brows: [-2, -3, -2, 3],
    look: { x: 4, y: -1 },
    follow: 0.6,
  },
  wave: {
    lean: -1,
    head: -3,
    far: arm({ x: 330, y: 238 }, 'spread', -1),
    lids: [-2, -2, 4, 4],
    brows: [-3, -4, -3, 4],
    mouth: 'open',
    look: { x: 3, y: 0 },
  },
} satisfies Record<string, Partial<PoseSpec>>;

export type Pose = keyof typeof SPECS;

const BODY_PROPS = new Set(['tk-p-scan', 'tk-p-clean']);

function resolve(changes: Partial<PoseSpec>): ResolvedPose {
  const spec: PoseSpec = { ...BASE, ...changes };
  const target = (side: ArmSpec): Point =>
    side.frame === 'world' ? toBody(spec, side.reach) : side.reach;
  const limb = (shoulder: Point, lengths: Pair, side: ArmSpec): Bones =>
    bones(shoulder, lengths, solve(shoulder, lengths, side, target(side)));
  const move =
    spec.lift === 0 && spec.shift === 0 ? '' : `translate(${spec.shift}px,${spec.lift}px) `;
  const scale = spec.stretch === 1 ? '' : ` scale(${widen(spec.stretch)},${spec.stretch})`;
  const turn = `translate(${ROOT.x}px,${ROOT.y}px) rotate(${spec.lean}deg)${scale}`;
  const back = `translate(${-ROOT.x}px,${-ROOT.y}px)`;
  const closed = spec.eyes !== 'open';
  const [lidNear, lidFar, lowNear, lowFar] = spec.lids;
  const [liftNear, turnNear, liftFar, turnFar] = spec.brows;
  return {
    root: spec.lean === 0 && scale === '' ? move : `${move}${turn} ${back}`,
    head: spec.head,
    sp1: grow(SPINES, 1 + 0.075 * spec.bristle),
    sp2: grow(SPINES, 1 + 0.05 * spec.bristle),
    shadow: `translate(${round(196 + spec.lean * 2.4)}px,404px) scale(${spec.ball ? 0.98 : 1},1)`,
    near: limb(SHOULDER_NEAR, ARM_NEAR, spec.near),
    far: limb(SHOULDER_FAR, ARM_FAR, spec.far),
    nearPaw: `#tk-pw-n-${spec.near.paw}`,
    farPaw: `#tk-pw-f-${spec.far.paw === 'chalk' ? 'grip' : spec.far.paw}`,
    footNear: about(TOE_NEAR, spec.feet[0]),
    footFar: about(TOE_FAR, spec.feet[1]),
    eyes: spec.eyes,
    lidNear: closed ? 46 : lidNear,
    lidFar: closed ? 34 : lidFar,
    lowNear,
    lowFar,
    browNear: `translate(${BROW_NEAR.x}px,${BROW_NEAR.y + liftNear}px) rotate(${turnNear}deg)`,
    browFar: `translate(${BROW_FAR.x}px,${BROW_FAR.y + liftFar}px) rotate(${turnFar}deg)`,
    mouth: `#tk-m-${spec.mouth}`,
    glasses: spec.glassesUp ? about(GLASSES, -8, -10, -62) : '',
    look: spec.look,
    follow: spec.follow,
    back: spec.props.filter(id => !BODY_PROPS.has(id)),
    mid: spec.props.filter(id => BODY_PROPS.has(id)),
    pins: spec.pins,
    ball: spec.ball,
  };
}

export const POSES = Object.fromEntries(
  Object.entries(SPECS).map(([name, changes]) => [name, resolve(changes)]),
) as Record<Pose, ResolvedPose>;
