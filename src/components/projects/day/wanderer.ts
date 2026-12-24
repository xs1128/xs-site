import { FULL_PACE, advanceGait, createGait, type Gait } from './gait';
import { approach, clamp, mix, wrapAngle } from './math';
import { BOAT, PERSON, ROOT_RADIUS } from './measures';
import type { Stir } from './raft';

type Step =
  | { kind: 'go'; x: number; y: number; last: boolean }
  | { kind: 'face'; heading: () => number }
  | { kind: 'push'; left: number }
  | { kind: 'rest'; left: number };

const FASTEST_SPIN = 1.7;
const EYES_LEAD = 1.1;
const ELBOW_ROOM = 0.1;
const ARM_REACH = BOAT.halfLength + 0.1;
const NEAREST_TO_TREE = ROOT_RADIUS + ELBOW_ROOM;
const BOAT_NEAREST_TO_TREE = ROOT_RADIUS + 0.3;
const FURTHEST_FROM_TREE = 5;
const NEAREST_TO_EYE = -4.1;
const PUSH_CHANCE = 0.18;
const MAX_STEP = 0.05;
const AT_REST = 0.01;

export interface Wanderer {
  x: number;
  y: number;
  heading: number;
  speed: number;
  spin: number;
  lean: number;
  repose: number;
  gait: Gait;
  glance: { yaw: number; goal: number; left: number };
  boat: { x: number; y: number; vx: number; vy: number; heading: number };
  boatWake: number;
  plan: Step[];
}

export interface Ripple {
  x: number;
  y: number;
  strength: number;
}

export const createWanderer = (): Wanderer => ({
  x: PERSON.x,
  y: PERSON.y,
  heading: 0,
  speed: 0,
  spin: 0,
  lean: 0,
  repose: 0,
  gait: createGait({ x: PERSON.x, y: PERSON.y, heading: 0 }),
  glance: { yaw: 0, goal: 0, left: 1 },
  boat: { x: BOAT.x, y: BOAT.y, vx: 0, vy: 0, heading: 1.1 },
  boatWake: 0,
  plan: [{ kind: 'rest', left: 1.5 }],
});

function routeAroundTree(
  { x, y }: Wanderer,
  toAngle: number,
  toDistance: number,
): Step[] {
  const [angle, distance] = [Math.atan2(x, y), Math.hypot(x, y)];
  const turn = wrapAngle(toAngle - angle);
  const count = Math.max(1, Math.ceil(Math.abs(turn) / 0.3));
  return Array.from({ length: count }, (_, i) => {
    const part = (i + 1) / count;
    const last = i === count - 1;
    const away = last
      ? toDistance
      : mix(distance, toDistance, Math.min(1, part * 3));
    return {
      kind: 'go',
      x: Math.sin(angle + turn * part) * away,
      y: Math.max(NEAREST_TO_EYE, Math.cos(angle + turn * part) * away),
      last,
    };
  });
}

function planPush(who: Wanderer, random: () => number): Step[] {
  const { x, y } = who.boat;
  const boatAngle = Math.atan2(x, y);
  const side = wrapAngle(boatAngle - Math.atan2(who.x, who.y)) < 0 ? -1 : 1;
  const inwards = Math.min(
    0.9,
    0.2 +
      Math.max(0, Math.hypot(x, y) - 2.6) * 0.4 +
      Math.max(0, -3.6 - y) * 1.5,
  );
  const way = boatAngle + side * (Math.PI / 2 + inwards);
  const [startX, startY] = [x - Math.sin(way) * 0.7, y - Math.cos(way) * 0.7];
  return [
    ...routeAroundTree(
      who,
      Math.atan2(startX, startY),
      clamp(
        Math.hypot(startX, startY),
        ROOT_RADIUS + 0.2,
        FURTHEST_FROM_TREE - 0.1,
      ),
    ),
    { kind: 'face', heading: () => Math.atan2(x - who.x, y - who.y) },
    { kind: 'push', left: 0.7 + random() * 0.8 },
    { kind: 'rest', left: 1.5 + random() * 1.5 },
  ];
}

function planStroll(who: Wanderer, random: () => number): Step[] {
  const distance = 2.9 + random() * 1.5;
  const angle = Math.PI + (random() - random()) * 1.5;
  const lookAtTree: Step = {
    kind: 'face',
    heading: () => Math.atan2(-who.x, -who.y),
  };
  return [
    ...routeAroundTree(who, angle, distance),
    ...(random() < 0.5 ? [lookAtTree] : []),
    { kind: 'rest', left: 2 + random() * 4.5 },
  ];
}

export function roam(who: Wanderer, random: () => number = Math.random) {
  who.plan =
    random() > 1 - PUSH_CHANCE
      ? planPush(who, random)
      : planStroll(who, random);
}

const easing = (rate: number, dt: number) => 1 - Math.exp(-dt * rate);

const keepWithin = (
  spot: { x: number; y: number },
  low: number,
  high: number,
) => {
  const away = Math.hypot(spot.x, spot.y);
  const scale = clamp(away, low, high) / away;
  spot.x *= scale;
  spot.y *= scale;
};

interface Intent {
  pace: number;
  heading: number;
  pushing?: boolean;
}

function followPlan(who: Wanderer, step: Step, dt: number): Intent {
  const { boat, plan } = who;
  const [toBoatX, toBoatY] = [boat.x - who.x, boat.y - who.y];
  const gap = Math.hypot(toBoatX, toBoatY);
  const boatAngle = Math.atan2(toBoatX, toBoatY);
  const offFrom = (heading: number) => wrapAngle(heading - who.heading);

  switch (step.kind) {
    case 'rest':
      step.left -= dt;
      if (step.left <= 0) plan.shift();
      return { pace: 0, heading: who.heading };
    case 'face': {
      const heading = step.heading();
      if (Math.abs(offFrom(heading)) < 0.06) plan.shift();
      return { pace: 0, heading };
    }
    case 'push': {
      const pushing = gap < ARM_REACH + 0.02;
      const away = Math.hypot(boat.x, boat.y);
      const leaving = boat.y < NEAREST_TO_EYE && Math.cos(who.heading) < 0;
      if (
        step.left <= 0 ||
        away < BOAT_NEAREST_TO_TREE ||
        away > FURTHEST_FROM_TREE ||
        (pushing && leaving)
      )
        plan.shift();
      const pace = pushing
        ? 0.6 * Math.max(0, who.lean * 2 - 1)
        : 0.8 * Math.max(0, Math.cos(offFrom(boatAngle))) ** 2;
      return { pace, heading: boatAngle, pushing };
    }
    case 'go': {
      const wanted = Math.atan2(step.x - who.x, step.y - who.y);
      const boatSide = wrapAngle(boatAngle - wanted);
      const detour =
        gap < 0.5 && Math.abs(boatSide) < 1
          ? (boatSide < 0 ? 1 : -1) * (1 - Math.abs(boatSide)) * 1.3
          : 0;
      const left = Math.hypot(step.x - who.x, step.y - who.y);
      const boatIsThere = gap < ARM_REACH + 0.05 && left < 0.4;
      if (left < (step.last ? 0.08 : 0.35) || boatIsThere) plan.shift();
      const heading = wanted + detour;
      const slowing = step.last ? clamp(left / 0.3, 0.45) : 1;
      return {
        pace: slowing * Math.max(0, Math.cos(offFrom(heading))) ** 3,
        heading,
      };
    }
  }
}

function turnTowards(who: Wanderer, heading: number, dt: number) {
  const off = wrapAngle(heading - who.heading);
  const wanted = clamp(off * 2.6, -FASTEST_SPIN, FASTEST_SPIN);
  who.spin = approach(who.spin, wanted, easing(6, dt), 0.002);
  who.heading += who.spin * dt;
  return off;
}

function lookAround(
  who: Wanderer,
  ahead: number,
  resting: boolean,
  dt: number,
) {
  const { glance } = who;
  glance.left -= dt;
  if (glance.left <= 0) {
    const reach = resting ? 0.9 : 0.35;
    glance.goal = Math.random() < 0.4 ? 0 : (Math.random() * 2 - 1) * reach;
    glance.left = 1.4 + Math.random() * 2.6;
  }
  const goal = clamp(ahead * EYES_LEAD + glance.goal, -1.1, 1.1);
  glance.yaw = mix(glance.yaw, goal, easing(4.5, dt));
}

function floatBoat(who: Wanderer, pushing: boolean, dt: number): Ripple[] {
  const { boat } = who;
  const [forwardX, forwardY] = [Math.sin(who.heading), Math.cos(who.heading)];
  const [dx, dy] = [boat.x - who.x, boat.y - who.y];
  const gap = Math.hypot(dx, dy) || 1;
  if (pushing && who.speed) {
    boat.x = who.x + forwardX * ARM_REACH;
    boat.y = who.y + forwardY * ARM_REACH;
    boat.vx = forwardX * who.speed * FULL_PACE;
    boat.vy = forwardY * who.speed * FULL_PACE;
  } else if (gap < ARM_REACH - 0.02) {
    const overlap = (ARM_REACH - 0.02 - gap) / gap;
    who.x -= dx * overlap;
    who.y -= dy * overlap;
  }
  if (!boat.vx && !boat.vy) return [];
  if (!pushing) {
    const away = Math.hypot(boat.x, boat.y);
    if (away < BOAT_NEAREST_TO_TREE || away > FURTHEST_FROM_TREE)
      boat.vx = boat.vy = 0;
    boat.x += boat.vx * dt;
    boat.y += boat.vy * dt;
    const drag = Math.exp(-dt * 0.9);
    boat.vx *= drag;
    boat.vy *= drag;
    if (Math.hypot(boat.vx, boat.vy) < 0.02) boat.vx = boat.vy = 0;
  }
  const off = wrapAngle(Math.atan2(boat.vx, boat.vy) - boat.heading);
  const toNearerBow =
    Math.abs(off) > Math.PI / 2 ? wrapAngle(off + Math.PI) : off;
  boat.heading += toNearerBow * easing(3, dt);
  const before = Math.floor(who.boatWake);
  who.boatWake += Math.hypot(boat.vx, boat.vy) * dt * 6;
  return Math.floor(who.boatWake) === before
    ? []
    : [{ x: boat.x, y: boat.y, strength: 0.35 }];
}

export function wander(
  who: Wanderer,
  seconds: number,
  visitor: number | null = null,
): Ripple[] {
  const dt = Math.min(seconds, MAX_STEP);
  if (dt <= 0) return [];
  const step = who.plan[0];
  const intent: Intent =
    visitor === null && step
      ? followPlan(who, step, dt)
      : { pace: 0, heading: visitor ?? who.heading };
  const { pace, heading, pushing = false } = intent;
  const off = turnTowards(who, heading, dt);
  lookAround(who, off, pace === 0, dt);
  who.speed = approach(who.speed, pace, easing(3.6, dt), AT_REST);
  who.lean = approach(who.lean, pushing ? 1 : 0, easing(3.2, dt), AT_REST);

  const isResting = visitor === null && step?.kind === 'rest' && !who.speed;
  who.repose = approach(
    who.repose,
    isResting ? 1 : 0,
    easing(isResting ? 1.4 : 5, dt),
    AT_REST,
  );

  const distance = who.speed * FULL_PACE * dt;
  who.x += Math.sin(who.heading) * distance;
  who.y += Math.cos(who.heading) * distance;
  keepWithin(who, NEAREST_TO_TREE, FURTHEST_FROM_TREE);
  if (step?.kind === 'push' && pushing) step.left -= distance;

  const boatRipples = floatBoat(who, pushing, dt);
  const footRipples = advanceGait(who, who.gait, dt).map(({ x, y }) => ({
    x,
    y,
    strength: 0.4,
  }));
  return [...footRipples, ...boatRipples];
}

export function stirOf({ x, y, heading, speed }: Wanderer): Stir | null {
  const pace = speed * FULL_PACE;
  return pace > 0.05
    ? { x, y, vx: Math.sin(heading) * pace, vy: Math.cos(heading) * pace }
    : null;
}
