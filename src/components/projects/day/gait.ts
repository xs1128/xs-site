import {
  approach,
  clamp,
  mix,
  periodicCurve,
  smoothstep,
  wrapAngle,
} from './math';
import { PERSON } from './measures';

const { cos, hypot, max, min, sin, sqrt } = Math;
const { height } = PERSON;

export const FULL_PACE = 0.24;
export const DOUBLE_SUPPORT = 0.134;
export const STANCE = 0.5 + DOUBLE_SUPPORT;
const FULL_CADENCE = 0.84;
const SLOWEST_CADENCE = 0.62;
const REST = DOUBLE_SUPPORT / 2;
const UNDER_HIP = 0.245;
const LIFT = 0.036;
const FOOT = { ankle: 0.039, heel: 0.035, ball: 0.085 };
const TOLERATED_DRIFT = 0.035 * height;
const TOLERATED_TWIST = 0.3;

const heelRise = periodicCurve([
  [0, -0.3],
  [0.045, -0.12],
  [0.09, 0],
  [0.33, 0],
  [0.42, 0.04],
  [0.5, 0.13],
  [0.56, 0.4],
  [STANCE, 0.86],
  [0.68, 0.98],
  [0.76, 0.62],
  [0.86, 0.06],
  [0.94, -0.24],
]);

export interface Place {
  x: number;
  y: number;
  heading: number;
}

export interface Foot {
  planted: Place;
  from: Place;
}

export interface Gait {
  phase: number;
  stride: number;
  effort: number;
  feet: [left: Foot, right: Foot];
}

export interface Body extends Place {
  speed: number;
  spin: number;
}

export interface FootPose extends Place {
  heelRise: number;
  ankle: { ahead: number; up: number };
}

export const SIDES = [-1, 1] as const;
export type Side = (typeof SIDES)[number];
const indexOf = (side: Side) => (side < 0 ? 0 : 1);
export const phaseOf = ({ phase }: Gait, side: Side) => {
  const at = side < 0 ? phase : phase + 0.5;
  return at - Math.floor(at);
};

function homeOf({ x, y, heading }: Place, side: Side, stride: number): Place {
  const apart = side * mix(0.054, 0.04, stride) * height;
  const stagger = -side * 0.022 * height * (1 - stride);
  return {
    x: x + cos(heading) * apart + sin(heading) * stagger,
    y: y - sin(heading) * apart + cos(heading) * stagger,
    heading: heading + side * mix(0.2, 0.09, stride),
  };
}

export function createGait(body: Place): Gait {
  const footAt = (side: Side): Foot => {
    const home = homeOf(body, side, 0);
    return { planted: home, from: home };
  };
  return {
    phase: REST,
    stride: 0,
    effort: 0,
    feet: [footAt(-1), footAt(1)],
  };
}

function landingPlace(
  body: Body,
  side: Side,
  secondsLeft: number,
  cadence: number,
) {
  const turn = clamp(body.spin * secondsLeft, -0.9, 0.9);
  const way = body.heading + turn / 2;
  const reach = body.speed * FULL_PACE * (secondsLeft + UNDER_HIP / cadence);
  return homeOf(
    {
      x: body.x + sin(way) * reach,
      y: body.y + cos(way) * reach,
      heading: body.heading + turn,
    },
    side,
    min(1, body.speed * 1.5),
  );
}

function hasDrifted(body: Body, { feet }: Gait) {
  return SIDES.some((side) => {
    const { planted } = feet[indexOf(side)];
    const home = homeOf(body, side, 0);
    return (
      hypot(planted.x - home.x, planted.y - home.y) > TOLERATED_DRIFT ||
      Math.abs(wrapAngle(planted.heading - home.heading)) > TOLERATED_TWIST
    );
  });
}

const isAtRest = ({ phase }: Gait) => Math.abs((phase % 0.5) - REST) < 1e-6;

export function advanceGait(body: Body, gait: Gait, seconds: number): Place[] {
  const { feet } = gait;
  const isOnWay = body.speed > 0 || hasDrifted(body, gait);
  const waits = isAtRest(gait);
  const ease = (rate: number) => 1 - Math.exp(-seconds * rate);
  const effort = isOnWay || !waits ? max(0.4, body.speed) : 0;
  gait.effort = approach(gait.effort, effort, ease(7), 0.01);
  gait.stride = approach(gait.stride, body.speed, ease(5), 0.01);
  if (!isOnWay && waits) return [];

  const cadence = max(SLOWEST_CADENCE, FULL_CADENCE * sqrt(body.speed));
  const before = gait.phase;
  let after = before + cadence * seconds;
  const nextRest = Math.floor((before - REST) / 0.5 + 1 + 1e-6) * 0.5 + REST;
  if (!isOnWay && after >= nextRest) after = nextRest;
  gait.phase = after;

  const landed: Place[] = [];
  for (const side of SIDES) {
    const foot = feet[indexOf(side)];
    const shift = side < 0 ? 0 : 0.5;
    const passes = (mark: number) =>
      Math.floor(after + shift - mark) > Math.floor(before + shift - mark);
    if (passes(STANCE)) foot.from = foot.planted;
    const at = phaseOf(gait, side);
    if (at >= STANCE) {
      const left = (1 - at) / cadence;
      foot.planted = landingPlace(body, side, left, cadence);
    }
    if (passes(0)) landed.push(foot.planted);
  }
  gait.phase = after - Math.floor(after);
  return landed;
}

export function footPose(gait: Gait, side: Side): FootPose {
  const { planted, from } = gait.feet[indexOf(side)];
  const at = phaseOf(gait, side);
  const swing = clamp((at - STANCE) / (1 - STANCE));
  const isSwinging = at > STANCE;
  const moved = isSwinging ? smoothstep(0, 0.93, swing) : 1;
  const roll = max(gait.stride, 0.45 * gait.effort);
  const rise = heelRise(at) * roll;
  const [s, c] = [sin(rise), cos(rise)];
  const pivot = rise > 0 ? FOOT.ball : -FOOT.heel;
  const lift = isSwinging
    ? sin(Math.PI * swing ** 0.7) ** 1.5 * LIFT * max(roll, 0.75 * gait.effort)
    : 0;
  return {
    x: mix(from.x, planted.x, moved),
    y: mix(from.y, planted.y, moved),
    heading: from.heading + wrapAngle(planted.heading - from.heading) * moved,
    heelRise: rise,
    ankle: {
      ahead: pivot * (1 - c) + FOOT.ankle * s,
      up: pivot * s + FOOT.ankle * c + lift,
    },
  };
}
