import { approach, clamp, mix, wrapAngle } from './math';
import { BOAT, PERSON, ROOT_RADIUS } from './measures';
import type { Stir } from './raft';

type Step =
  | { kind: 'go'; x: number; y: number; last: boolean }
  | { kind: 'face'; heading: () => number }
  | { kind: 'push'; left: number }
  | { kind: 'rest'; left: number };

export const STRIDE = 0.17;
const WALKING_PACE = 0.42;
const TURNING_RATE = 3.4;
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
  walked: number;
  turning: number;
  lean: number;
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
  walked: 0,
  turning: 0,
  lean: 0,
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

function followPlan(who: Wanderer, step: Step | undefined, dt: number) {
  const { boat, plan } = who;
  const [toBoatX, toBoatY] = [boat.x - who.x, boat.y - who.y];
  const gap = Math.hypot(toBoatX, toBoatY);
  const boatAngle = Math.atan2(toBoatX, toBoatY);
  const turnTo = (angle: number) => {
    const off = wrapAngle(angle - who.heading);
    const turned = off * easing(TURNING_RATE, dt);
    who.heading += turned;
    return { off, turned };
  };

  switch (step?.kind) {
    case 'rest':
      step.left -= dt;
      if (step.left <= 0) plan.shift();
      break;
    case 'push': {
      const pushing = gap < ARM_REACH + 0.02;
      const { off, turned } = turnTo(boatAngle);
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
        : Math.cos(off) ** 2;
      return { pace, turned, pushing };
    }
    case 'face': {
      const { off, turned } = turnTo(step.heading());
      if (Math.abs(off) < 0.04) plan.shift();
      return { pace: 0, turned, pushing: false };
    }
    case 'go': {
      const wanted = Math.atan2(step.x - who.x, step.y - who.y);
      const boatSide = wrapAngle(boatAngle - wanted);
      const detour =
        gap < 0.5 && Math.abs(boatSide) < 1
          ? (boatSide < 0 ? 1 : -1) * (1 - Math.abs(boatSide)) * 1.3
          : 0;
      const { off, turned } = turnTo(wanted + detour);
      const left = Math.hypot(step.x - who.x, step.y - who.y);
      const boatIsThere = gap < ARM_REACH + 0.05 && left < 0.4;
      if (left < (step.last ? 0.08 : 0.35) || boatIsThere) plan.shift();
      return { pace: Math.max(0, Math.cos(off)) ** 2, turned, pushing: false };
    }
  }
  return { pace: 0, turned: 0, pushing: false };
}

function floatBoat(who: Wanderer, pushing: boolean, dt: number): Ripple[] {
  const { boat } = who;
  const [forwardX, forwardY] = [Math.sin(who.heading), Math.cos(who.heading)];
  const [dx, dy] = [boat.x - who.x, boat.y - who.y];
  const gap = Math.hypot(dx, dy) || 1;
  if (pushing && who.speed) {
    boat.x = who.x + forwardX * ARM_REACH;
    boat.y = who.y + forwardY * ARM_REACH;
    boat.vx = forwardX * who.speed * WALKING_PACE;
    boat.vy = forwardY * who.speed * WALKING_PACE;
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
  playing: boolean,
  seconds: number,
): Ripple[] {
  const dt = Math.min(seconds, MAX_STEP);
  if (dt <= 0) return [];
  const step = playing ? who.plan[0] : undefined;
  const { pace, turned, pushing } = followPlan(who, step, dt);
  who.speed = approach(who.speed, pace, easing(6, dt), AT_REST);
  const treading = Math.min(1, Math.abs(turned) / dt / 0.9);
  who.turning = approach(who.turning, treading, easing(8, dt), AT_REST);
  who.lean = approach(who.lean, pushing ? 1 : 0, easing(5, dt), AT_REST);

  const distance = who.speed * WALKING_PACE * dt;
  const [forwardX, forwardY] = [Math.sin(who.heading), Math.cos(who.heading)];
  who.x += forwardX * distance;
  who.y += forwardY * distance;
  keepWithin(who, NEAREST_TO_TREE, FURTHEST_FROM_TREE);
  if (step?.kind === 'push' && pushing) step.left -= distance;

  const ripples: Ripple[] = [];
  const stepsBefore = Math.floor(who.walked / STRIDE);
  who.walked += distance + who.turning * (1 - who.speed) * 0.3 * dt;
  const steps = Math.floor(who.walked / STRIDE);
  if (steps > stepsBefore) {
    const side = steps % 2 ? 0.02 : -0.02;
    ripples.push({
      x: who.x + forwardY * side,
      y: who.y - forwardX * side,
      strength: 0.4,
    });
  }
  return [...ripples, ...floatBoat(who, pushing, dt)];
}

export const isMoving = ({ speed, turning, lean, boat }: Wanderer) =>
  speed !== 0 ||
  turning !== 0 ||
  (lean !== 0 && lean !== 1) ||
  boat.vx !== 0 ||
  boat.vy !== 0;

export function stirOf({ x, y, heading, speed }: Wanderer): Stir | null {
  const pace = speed * WALKING_PACE;
  return pace > 0.05
    ? { x, y, vx: Math.sin(heading) * pace, vy: Math.cos(heading) * pace }
    : null;
}
