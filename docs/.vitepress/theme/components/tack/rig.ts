// Tack's rig: the joints of the drawing and the maths that turns a pose into part transforms.
// Every part in TackSprite is drawn in one rest pose, in viewBox units; these are its pivots.

export interface Point {
  x: number;
  y: number;
}

export type Paw = 'open' | 'grip' | 'pinch' | 'spread' | 'chalk';
export type Frame = 'world' | 'body';
export type Angles = readonly [shoulder: number, elbow: number, wrist: number];
export type Pair = readonly [near: number, far: number];
export type Bones = readonly [shoulder: string, elbow: string, wrist: string];

export interface ArmSpec {
  reach: Point;
  frame: Frame;
  paw: Paw;
  // 1 or -1: the side the elbow bends to.
  bend: number;
  wrist: number;
}

// How the whole body stands: lean in degrees, shift and lift in units, stretch above 1 is taller.
export interface Stance {
  lean: number;
  shift: number;
  lift: number;
  stretch: number;
}

export const ROOT = { x: 214, y: 396 };
export const NECK = { x: 232, y: 214 };
export const SPINES = { x: 198, y: 398 };
export const GLASSES = { x: 268, y: 172 };
export const BROW_NEAR = { x: 246, y: 128 };
export const BROW_FAR = { x: 293, y: 122 };
export const TOE_NEAR = { x: 260, y: 404 };
export const TOE_FAR = { x: 178, y: 400 };
export const SHOULDER_NEAR = { x: 190, y: 240 };
export const SHOULDER_FAR = { x: 268, y: 234 };
export const ARM_NEAR: Pair = [46, 42];
export const ARM_FAR: Pair = [44, 40];
// The point of each paw that holds things, in the paw's own frame (the wrist at 0,0).
const GRIP: Record<Paw, Point> = {
  open: { x: 0, y: 17.3 },
  grip: { x: 0, y: 13.8 },
  pinch: { x: 7.4, y: 30.6 },
  spread: { x: 0, y: 16.1 },
  chalk: { x: 2.3, y: 37.3 },
};

const DEG = Math.PI / 180;
export const round = (value: number): number => Math.round(value * 100) / 100;
const normal = (angle: number): number => round(((((angle + 180) % 360) + 360) % 360) - 180);
const clamp = (value: number, low: number, high: number): number =>
  Math.min(Math.max(value, low), high);
// Squash and stretch keep the area: a taller body is also narrower.
export const widen = (stretch: number): number => round(1 / Math.sqrt(stretch));

export function arm(reach: Point, paw: Paw, bend = 1, wrist = 0, frame: Frame = 'body'): ArmSpec {
  return { reach, frame, paw, bend, wrist };
}

// A CSS transform that turns (and moves) a part about a pivot.
export function about(pivot: Point, turn: number, dx = 0, dy = 0): string {
  if (turn === 0 && dx === 0 && dy === 0) {
    return '';
  }
  const at = `translate(${round(pivot.x + dx)}px,${round(pivot.y + dy)}px)`;
  return `${at} rotate(${round(turn)}deg) translate(${-pivot.x}px,${-pivot.y}px)`;
}

// A CSS transform that scales a part about a pivot.
export function grow(pivot: Point, by: number): string {
  if (by === 1) {
    return '';
  }
  return `translate(${pivot.x}px,${pivot.y}px) scale(${by}) translate(${-pivot.x}px,${-pivot.y}px)`;
}

// A point on the sheet, in the body's own frame (undoing the lean, lift and stretch).
export function toBody(stance: Stance, point: Point): Point {
  const turn = -stance.lean * DEG;
  const x = point.x - stance.shift - ROOT.x;
  const y = point.y - stance.lift - ROOT.y;
  return {
    x: ROOT.x + (x * Math.cos(turn) - y * Math.sin(turn)) / widen(stance.stretch),
    y: ROOT.y + (x * Math.sin(turn) + y * Math.cos(turn)) / stance.stretch,
  };
}

// CSS transforms for the three bones of an arm: each bone moves to its joint, then turns. The
// joint offset is part of the same transform (not the `translate` property), so a pose change
// interpolates the turn only.
export function bones(
  shoulder: Point,
  [upper, lower]: Pair,
  [first, second, third]: Angles,
): Bones {
  const at = (x: number, y: number, turn: number): string =>
    `translate(${x}px,${y}px) rotate(${turn}deg)`;
  return [at(shoulder.x, shoulder.y, first), at(0, upper, second), at(0, lower, third)];
}

// Two-bone solver. The second bone runs from the elbow to the grip point of the paw, so the paw
// lands exactly on the target. Returns the shoulder, elbow and wrist turns (0 points down).
export function solve(shoulder: Point, [upper, lower]: Pair, spec: ArmSpec, target: Point): Angles {
  const grip = GRIP[spec.paw];
  const wrist = spec.wrist * DEG;
  const gx = grip.x * Math.cos(wrist) - grip.y * Math.sin(wrist);
  const gy = lower + grip.x * Math.sin(wrist) + grip.y * Math.cos(wrist);
  const second = Math.hypot(gx, gy);
  const tilt = Math.atan2(gy, gx) - Math.PI / 2;
  const distance = Math.hypot(target.x - shoulder.x, target.y - shoulder.y);
  const span = clamp(distance, Math.abs(upper - second) + 0.001, upper + second - 0.001);
  const inner = Math.acos((upper * upper + span * span - second * second) / (2 * upper * span));
  const toward = Math.atan2(target.y - shoulder.y, target.x - shoulder.x);
  const first = toward - spec.bend * inner;
  const elbow = {
    x: shoulder.x + upper * Math.cos(first),
    y: shoulder.y + upper * Math.sin(first),
  };
  const reach = Math.atan2(target.y - elbow.y, target.x - elbow.x) - tilt;
  return [normal(first / DEG - 90), normal((reach - first) / DEG), round(spec.wrist)];
}
