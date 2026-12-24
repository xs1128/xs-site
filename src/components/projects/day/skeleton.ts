import { SIDES, footPose, phaseOf, type Side } from './gait';
import {
  add,
  clamp,
  dot,
  frameOf,
  length,
  mix,
  mixVec3,
  normalize,
  smoothstep,
  subtract,
  within,
  wrapAngle,
  type Frame,
  type Vec3,
} from './math';
import { BOAT, PERSON } from './measures';
import type { Wanderer } from './wanderer';

const { PI, atan2, cos, hypot, max, min, sin, sqrt } = Math;
const { height, wading } = PERSON;
const TURN = 2 * PI;

const THIGH = 0.24;
const SHIN = 0.246;
const UPPER_ARM = 0.168;
const FOREARM = 0.146;
const HIP_WIDTH = 0.05;
const SHOULDER_WIDTH = 0.09;
const SPINE = 0.3;
const FULL_REACH = (THIGH + SHIN) * 0.998;

export interface Joint {
  at: Vec3;
  frame: Frame;
}

export interface Leg {
  hip: Vec3;
  knee: Vec3;
  ankle: Vec3;
  heading: number;
  heelRise: number;
}

export interface Arm {
  shoulder: Vec3;
  elbow: Vec3;
  wrist: Vec3;
  hand: Vec3;
  palm: Vec3;
}

export interface Skeleton {
  pelvis: Joint;
  neck: Joint;
  head: Joint;
  legs: readonly [left: Leg, right: Leg];
  arms: readonly [left: Arm, right: Arm];
}

export interface Pose {
  who: Pick<
    Wanderer,
    'x' | 'y' | 'heading' | 'speed' | 'lean' | 'repose' | 'gait' | 'glance'
  >;
  greeting: number;
  clock: number;
  eye: Vec3;
}

export function bendLimb(
  from: Vec3,
  to: Vec3,
  upper: number,
  lower: number,
  towards: Vec3,
): [joint: Vec3, end: Vec3] {
  const way = subtract(to, from);
  const reach = min(length(way), (upper + lower) * 0.999);
  const direction = normalize(way);
  const along = (upper ** 2 - lower ** 2 + reach ** 2) / (2 * max(reach, 1e-4));
  const out = sqrt(max(0, upper ** 2 - along ** 2));
  const side = normalize(add(towards, direction, -dot(towards, direction)));
  return [
    add(add(from, direction, along), side, out),
    add(from, direction, reach),
  ];
}

const scaled = (frame: Frame, x: number, y: number, z: number) =>
  within(frame, x * height, y * height, z * height);
const wave = (turns: number) => cos(TURN * turns);

export function strideBob(stride: number, phase: number) {
  return stride * 0.0095 * wave(2 * (phase - 0.3));
}

export function poseSkeleton({ who, greeting, clock, eye }: Pose): Skeleton {
  const { gait, lean, repose, glance } = who;
  const { stride, phase } = gait;
  const standing = 1 - max(stride, gait.effort);
  const level = frameOf(who.heading);

  const legShift = Math.tanh(2.4 * sin(clock * 0.41)) * standing * (1 - lean);
  const breath = sin(clock * 1.5);
  const sideways =
    -0.014 * wave(phase - 0.3) * max(stride, 0.6 * gait.effort) +
    0.03 * legShift;

  const feet = SIDES.map((side) => {
    const { x, y, heading, ankle, heelRise } = footPose(gait, side);
    const at: Vec3 = [
      x + sin(heading) * ankle.ahead * height,
      y + cos(heading) * ankle.ahead * height,
      (ankle.up - wading) * height,
    ];
    return { at, heading, heelRise };
  });
  const feetHeading =
    who.heading +
    clamp(
      (wrapAngle(feet[0].heading - who.heading) +
        wrapAngle(feet[1].heading - who.heading)) /
        2,
      -0.6,
      0.6,
    );

  const pelvisFrame = frameOf(
    feetHeading + 0.09 * stride * wave(phase),
    0.04 * stride + 0.5 * lean,
    -0.07 * stride * wave(phase - 0.2) + 0.1 * legShift,
  );
  const hipAt = (centre: Vec3, side: Side) =>
    add(centre, scaled(pelvisFrame, side * HIP_WIDTH, 0, -0.008));
  const wantedHeight =
    mix(0.527, 0.5205, stride) + strideBob(stride, phase) - 0.045 * lean;
  let pelvisAt = add(
    [who.x, who.y, (wantedHeight - wading) * height],
    scaled(level, sideways, -0.035 * lean, 0),
  );
  const drop = SIDES.reduce((most, side, i) => {
    const hip = hipAt(pelvisAt, side);
    const { at } = feet[i];
    const apart = hypot(hip[0] - at[0], hip[1] - at[1]);
    const highest =
      at[2] + sqrt(max(0, (FULL_REACH * height) ** 2 - apart ** 2));
    return max(most, hip[2] - highest);
  }, 0);
  pelvisAt = add(pelvisAt, [0, 0, -min(drop, 0.09 * height)]);

  const chestFrame = frameOf(
    who.heading -
      0.1 * stride * wave(phase - 0.03) +
      0.25 * glance.yaw * standing,
    0.05 * stride + 0.62 * lean - 0.02 * standing - 0.012 * breath * standing,
    0.03 * stride * wave(phase - 0.2) - 0.06 * legShift - 0.06 * greeting,
  );
  const rib = add(pelvisAt, scaled(pelvisFrame, 0, 0, 0.1));
  const neckAt = add(rib, scaled(chestFrame, 0, 0, SPINE - 0.1));

  const legs = SIDES.map((side, i): Leg => {
    const hip = hipAt(pelvisAt, side);
    const { at, heading, heelRise } = feet[i];
    const kneeWay = frameOf((heading + feetHeading) / 2 + side * 0.06).ahead;
    const [knee, ankle] = bendLimb(
      hip,
      at,
      THIGH * height,
      SHIN * height,
      kneeWay,
    );
    return { hip, knee, ankle, heading, heelRise };
  });

  const lookFrom = add(neckAt, scaled(chestFrame, 0, 0.012, 0.045));
  const [yaw, pitch, awe] = (() => {
    const { ahead } = level;
    const fromTree = hypot(who.x, who.y);
    const facingTree =
      fromTree > 0.3 ? -(who.x * ahead[0] + who.y * ahead[1]) / fromTree : 0;
    const awe = smoothstep(0.8, 0.97, facingTree) * standing;
    const [x, y, z] = subtract(eye, lookFrom);
    const toVisitor = clamp(wrapAngle(atan2(x, y) - who.heading), -1.2, 1.2);
    return [
      mix(glance.yaw * (1 - 0.6 * awe), toVisitor, greeting),
      mix(0.4 * awe - 0.07 * stride, atan2(z, hypot(x, y)), greeting) -
        0.12 * lean,
      awe * (1 - greeting),
    ];
  })();
  const head: Joint = {
    at: lookFrom,
    frame: frameOf(who.heading + yaw, -pitch, 0.07 * greeting),
  };

  const armFrame = frameOf(
    who.heading - 0.12 * stride * wave(phase - 0.03),
    0.25 * lean,
  );
  const arms = SIDES.map((side): Arm => {
    const shoulder = add(
      neckAt,
      scaled(chestFrame, side * SHOULDER_WIDTH, 0, -0.035 + 0.0025 * breath),
    );
    const beat = phaseOf(gait, side < 0 ? 1 : -1);
    const idle = sin(clock * 0.9 + side) * 0.02 * standing;
    const swing = 0.23 * stride * wave(beat - 0.03) - 0.03 + idle;
    const bend =
      mix(0.24, 0.32, stride) + 0.13 * stride * wave(beat - 0.11) + idle;
    const loose = 0.16 * stride * wave(beat - 0.2);
    const out = 0.17 + 0.02 * breath * standing;
    let upper = normalize([side * sin(out), sin(swing), -cos(swing)]);
    let lower = normalize([
      side * (sin(out) * 0.7 - 0.16 * bend),
      sin(swing + bend),
      -cos(swing + bend),
    ]);
    let fingers = normalize([
      -side * 0.05,
      sin(swing + bend * 0.75 + loose),
      -cos(swing + bend * 0.75 + loose),
    ]);
    if (greeting > 0 && side > 0) {
      const wag = sin(clock * 7.6);
      const lagging = sin(clock * 7.6 - 0.9);
      upper = normalize(mixVec3(upper, [0.8, 0.22, 0.42], greeting));
      lower = normalize(mixVec3(lower, [0.12 + 0.38 * wag, 0.12, 1], greeting));
      fingers = normalize(
        mixVec3(fingers, [0.05 + 0.62 * lagging, 0.05, 1], greeting),
      );
    }
    const turned = (way: Vec3) => within(armFrame, ...way);
    let elbow = add(shoulder, turned(upper), UPPER_ARM * height);
    let wrist = add(elbow, turned(lower), FOREARM * height);
    let hand = turned(fingers);
    const reachFor = (goal: Vec3, elbowWay: Vec3, way: Vec3, share: number) => {
      if (share <= 0) return;
      const slack = subtract(elbow, mixVec3(shoulder, wrist, 0.5));
      [elbow, wrist] = bendLimb(
        shoulder,
        mixVec3(wrist, goal, share),
        UPPER_ARM * height,
        FOREARM * height,
        mixVec3(normalize(slack), elbowWay, share),
      );
      hand = normalize(mixVec3(hand, way, share));
    };
    const holdsHat = side > 0 ? awe * smoothstep(0.4, 1, repose) : 0;
    const inPocket = repose * (1 - holdsHat) * (1 - greeting);
    reachFor(
      add(pelvisAt, scaled(pelvisFrame, side * 0.092, 0.02, -0.004)),
      within(level, side * 0.55, -1, 0.1),
      within(level, -side * 0.75, -0.05, -0.65),
      smoothstep(0, 1, inPocket),
    );
    reachFor(
      add(head.at, scaled(head.frame, 0.094, 0.04, 0.05)),
      within(level, 0.9, 0.35, -0.35),
      within(head.frame, -0.1, 0.5, 0.85),
      holdsHat,
    );
    reachFor(
      add(
        [who.x, who.y, BOAT.height + 0.024 * height],
        scaled(level, side * 0.058, 0.2, 0),
      ),
      within(level, side * 0.8, -0.5, -0.4),
      within(level, 0, 1, -0.12),
      lean,
    );
    const palm = within(
      armFrame,
      side * mix(1, 0.15, max(lean, side > 0 ? greeting : 0)),
      side > 0 ? -greeting : 0,
      lean,
    );
    return { shoulder, elbow, wrist, hand, palm };
  });

  return {
    pelvis: { at: pelvisAt, frame: pelvisFrame },
    neck: { at: neckAt, frame: chestFrame },
    head,
    legs: [legs[0], legs[1]],
    arms: [arms[0], arms[1]],
  };
}
