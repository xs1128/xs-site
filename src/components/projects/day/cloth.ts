import {
  add,
  clamp,
  length,
  mix,
  smoothstep,
  subtract,
  type Vec3,
} from './math';
import { PERSON } from './measures';
import type { Joint, Leg } from './skeleton';

const { PI, cos, exp, hypot, max, min, sin, sqrt } = Math;
const { height } = PERSON;

const GRAVITY = 1.45;
const LONGEST_STEP = 1 / 45;
const TORN_AWAY = 0.6 * height;
const SOFTNESS = 0.017 * height;
const FULL_THIGH = 1.05;

type Flat = readonly [x: number, y: number];
type Place = (
  row: number,
  column: number,
  x: number,
  y: number,
  z: number,
) => void;

interface Hanger {
  pelvis: Joint;
  legs: readonly Leg[];
  length: number;
  width: number;
  front: number;
  back: number;
}

export interface Hem {
  hang(hanger: Hanger, clock: number, seconds: number, place: Place): void;
}

interface Post {
  x: number;
  y: number;
  radius: number;
}

function wrapAround(posts: readonly Post[], [outX, outY]: Flat): Flat {
  const [first] = posts;
  let [x, y, sum] = [0, 0, 0];
  for (const post of posts) {
    const support =
      (post.x - first.x) * outX + (post.y - first.y) * outY + post.radius;
    const weight = exp(support / SOFTNESS);
    x += weight * (post.x + outX * post.radius);
    y += weight * (post.y + outY * post.radius);
    sum += weight;
  }
  return [x / sum, y / sum];
}

function thighAt({ hip, knee }: Leg, drop: number, share: number): Post {
  const tall = max(hip[2] - knee[2], 0.1 * height);
  const down = clamp(drop / tall, 0, FULL_THIGH);
  const slant = min(length(subtract(knee, hip)) / tall, 1.5);
  return {
    x: mix(hip[0], knee[0], down),
    y: mix(hip[1], knee[1], down),
    radius: mix(0.04, 0.05, smoothstep(0, 0.5, share)) * slant * height,
  };
}

const foldAt = (angle: number, share: number, clock: number) =>
  0.0095 *
  height *
  share *
  (sin(angle * 5 + 0.9) + 0.6 * sin(angle * 8 + 2 + 0.4 * sin(clock * 0.8)));

export function createHem(rows: number, columns: number): Hem {
  const spots = new Float32Array(rows * columns * 3).fill(NaN);
  const speeds = new Float32Array(rows * columns * 3);

  const follow = (
    i: number,
    goal: Vec3,
    [outX, outY]: Flat,
    slack: number,
    share: number,
    breeze: number,
    seconds: number,
  ) => {
    const isLost = !(
      hypot(spots[i] - goal[0], spots[i + 1] - goal[1]) < TORN_AWAY
    );
    if (isLost) {
      spots.set(goal, i);
      speeds.fill(0, i, i + 3);
      return;
    }
    const pull = mix(34, 11, share ** 0.7);
    const steps = Math.ceil(seconds / LONGEST_STEP);
    const dt = steps ? seconds / steps : 0;
    const drag = exp(-dt * pull * 0.9);
    for (let n = 0; n < steps; n++) {
      for (let axis = 0; axis < 3; axis++) {
        const push =
          (goal[axis] - spots[i + axis]) * pull * pull +
          (axis === 0 ? breeze : 0);
        speeds[i + axis] = (speeds[i + axis] + push * dt) * drag;
        spots[i + axis] += speeds[i + axis] * dt;
      }
      const inside =
        (goal[0] - spots[i]) * outX + (goal[1] - spots[i + 1]) * outY - slack;
      if (inside > 0) {
        spots[i] += outX * inside;
        spots[i + 1] += outY * inside;
      }
    }
  };

  return {
    hang(
      { pelvis, legs, length: long, width, front, back },
      clock,
      seconds,
      place,
    ) {
      const { right, ahead } = pelvis.frame;
      const [hipX, hipY] = pelvis.at;
      for (let row = 0; row < rows; row++) {
        const share = (row + 1) / rows;
        const drop = share * long;
        const flare = height * (0.004 + 0.026 * share ** 1.4);
        const thighs = legs.map((leg) => thighAt(leg, drop, share));
        for (let column = 0; column < columns; column++) {
          const angle = (column / columns) * 2 * PI;
          const [c, s] = [cos(angle), sin(angle)];
          const wide = c * width;
          const deep = s * (s > 0 ? front : back);
          const [topX, topY, topZ] = [0, 1, 2].map(
            (axis) => pelvis.at[axis] + right[axis] * wide + ahead[axis] * deep,
          );
          const [wayX, wayY] = [
            right[0] * c + ahead[0] * s,
            right[1] * c + ahead[1] * s,
          ];
          const flat = hypot(wayX, wayY);
          const out: Flat = [wayX / flat, wayY / flat];
          const waist: Post = {
            x: mix(hipX, topX, mix(1, 0.72, share)),
            y: mix(hipY, topY, mix(1, 0.72, share)),
            radius: 0,
          };
          const [x, y] = wrapAround([waist, ...thighs], out);
          const loose = flare + foldAt(angle, share, clock);
          const goalX = x + out[0] * loose;
          const goalY = y + out[1] * loose;
          const sideways = hypot(goalX - topX, goalY - topY);
          const hung = sqrt(
            max(drop ** 2 - 0.8 * sideways ** 2, (0.7 * drop) ** 2),
          );
          const i = (row * columns + column) * 3;
          const breeze =
            share * height * (1.1 + 0.9 * sin(clock * 1.9 + angle * 1.5));
          follow(
            i,
            [goalX, goalY, topZ - hung],
            out,
            flare * 0.6,
            share,
            breeze,
            seconds,
          );
          place(row, column, spots[i], spots[i + 1], spots[i + 2]);
        }
      }
    },
  };
}

interface Pole {
  from: Vec3;
  spine: readonly [Vec3, Vec3];
  girth: number;
}

export interface Ribbon {
  readonly nodes: readonly Vec3[];
  blow(pole: Pole, clock: number, seconds: number): void;
}

function hold(
  nodes: Vec3[],
  a: number,
  b: number,
  excess: (gap: number) => number,
) {
  const way = subtract(nodes[b], nodes[a]);
  const gap = length(way) || 1e-6;
  const pull = excess(gap) / gap;
  const share = a === 0 ? 0 : 0.5;
  nodes[a] = add(nodes[a], way, pull * share);
  nodes[b] = add(nodes[b], way, pull * (share - 1));
}

export function createRibbon(count: number, link: number): Ribbon {
  let nodes: Vec3[] = [];
  let before: Vec3[] = [];

  const keepOut = (node: Vec3, { spine: [low, high], girth }: Pole): Vec3 => {
    const t = clamp((node[2] - low[2]) / (high[2] - low[2]), -0.6, 1);
    const [x, y] = [mix(low[0], high[0], t), mix(low[1], high[1], t)];
    const [dx, dy] = [node[0] - x, node[1] - y];
    const away = hypot(dx, dy) || 1e-6;
    const room = girth * mix(1.05, 0.8, smoothstep(0.6, 1, t));
    if (away > room) return node;
    return [x + (dx / away) * room, y + (dy / away) * room, node[2]];
  };

  return {
    get nodes() {
      return nodes;
    },
    blow(pole, clock, seconds) {
      const { from } = pole;
      const isLost =
        !nodes.length || length(subtract(nodes[0], from)) > TORN_AWAY;
      if (isLost) {
        nodes = Array.from({ length: count }, (_, i) =>
          keepOut([from[0], from[1], from[2] - i * link], pole),
        );
        before = nodes;
      }
      const steps = isLost ? 60 : Math.ceil(seconds / LONGEST_STEP);
      const dt = isLost ? LONGEST_STEP : steps ? seconds / steps : 0;
      for (let n = 0; n < steps; n++) {
        const gust =
          0.5 + 0.35 * sin(clock * 0.9) + 0.25 * sin(clock * 2.3 + 1);
        const moved = nodes.map((node, i): Vec3 => {
          if (i === 0) return from;
          const flutter = sin(clock * 4.1 - i * 0.8) * 0.5;
          const wind: Vec3 = [0.22 * gust, flutter * 0.16, flutter * 0.12];
          const speed = subtract(node, before[i]);
          const kept = exp(-dt * 2.6);
          const next = add(node, speed, kept);
          return [
            next[0] + wind[0] * 2.6 * dt * dt,
            next[1] + wind[1] * 2.6 * dt * dt,
            next[2] + (wind[2] * 2.6 - GRAVITY) * dt * dt,
          ];
        });
        for (let pass = 0; pass < 6; pass++)
          for (let i = 1; i < count; i++) {
            hold(moved, i - 1, i, (gap) => gap - link);
            if (i > 1) hold(moved, i - 2, i, (gap) => min(0, gap - 1.8 * link));
            moved[i] = keepOut(moved[i], pole);
          }
        before = nodes;
        nodes = moved;
      }
    },
  };
}
