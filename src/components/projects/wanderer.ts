import { BALL, LOOSE, PERSON, PILE } from './stone-pile';

// The person on the sand. Nobody steers him: he knows three moves, each a short
// plan made from where he stands. World units and seconds.
export type Move = 'walk' | 'push' | 'climb';
type Step =
  // Steps on the way may be cut short; the last one is walked to the end.
  | { kind: 'go'; x: number; y: number; last: boolean }
  | { kind: 'face'; heading: () => number }
  | { kind: 'climb'; up: boolean };

const PACE = 1.15;
const CLIMB = 0.85;
const TURN = 5;
// The walk goes round the pile, over the letters.
const ROUND = 3.05;
const STRIDE = 0.17;
const ROOM = 0.1;
// The sand keeps footprints this far from the pile, so nobody walks further.
export const TRAIL = 16;
const FURTHEST = TRAIL / 2 - 0.4;
const SUMMIT = PILE[4].rest[2] + PILE[4].size[2] - 0.02;

export interface Pile {
  places: readonly number[];
  turns: readonly number[];
  // The stones lie on each other; otherwise they drift.
  settled: boolean;
}
export interface Wanderer {
  x: number;
  y: number;
  z: number;
  // Where he faces: 0 looks at the pile from where he starts.
  heading: number;
  climbing: boolean;
  speed: number;
  // Distance walked: moves the legs.
  walked: number;
  // How far from the middle, while climbing.
  reach: number;
  // The stone that carries him while the pile drifts, and where on it.
  ride: { stone: number; at: number[] } | null;
  loose: { x: number; y: number; vx: number; vy: number };
  // What is left of his move.
  plan: Step[];
}
export interface Mark {
  kind: 'foot' | 'roll';
  x: number;
  y: number;
  heading: number;
}

export const createWanderer = (): Wanderer => ({
  x: PERSON.x,
  y: PERSON.y,
  z: 0,
  heading: 0,
  climbing: false,
  speed: 0,
  walked: 0,
  reach: 0,
  ride: null,
  loose: { x: LOOSE.x, y: LOOSE.y, vx: 0, vy: 0 },
  plan: [],
});

const into = (turns: readonly number[], stone: number, v: readonly number[]) =>
  [0, 1, 2].map((row) =>
    v.reduce((sum, n, i) => sum + turns[stone * 9 + i * 3 + row] * n, 0),
  );
const out = (turns: readonly number[], stone: number, v: readonly number[]) =>
  [0, 1, 2].map((i) =>
    v.reduce((sum, n, row) => sum + turns[stone * 9 + i * 3 + row] * n, 0),
  );

// How far the pile reaches from its middle, one way and at one height.
function reachAt({ places, turns }: Pile, angle: number, z: number) {
  const way = [Math.sin(angle), Math.cos(angle), 0];
  let reach = 0;
  PILE.forEach(({ size }, stone) => {
    const at = places.slice(stone * 3, stone * 3 + 3);
    const from = into(turns, stone, [-at[0], -at[1], z - at[2]]);
    const along = into(turns, stone, way);
    const o = from.map((v, i) => v / size[i]);
    const d = along.map((v, i) => v / size[i]);
    const dot = (a: number[], b: number[]) =>
      a.reduce((sum, v, i) => sum + v * b[i], 0);
    const a = dot(d, d);
    const b = dot(o, d);
    const h = b * b - a * (dot(o, o) - 1);
    if (h > 0) reach = Math.max(reach, (Math.sqrt(h) - b) / a);
  });
  const red = BALL.radius ** 2 - (z - BALL.rest[2]) ** 2;
  return Math.max(reach, red > 0 ? Math.sqrt(red) : 0);
}

export const touchesRed = (w: Wanderer) =>
  w.climbing && Math.abs(w.z + PERSON.tall / 2 - BALL.rest[2]) < 0.62;

const spot = (angle: number, away: number) => ({
  x: Math.sin(angle) * away,
  y: Math.cos(angle) * away,
});
const arc = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

// Round the pile, never through it.
function route(
  from: { angle: number; away: number },
  turned: number,
  away: number,
): Step[] {
  const count = Math.max(1, Math.ceil(Math.abs(turned) / 0.3));
  return Array.from({ length: count }, (_, i) => {
    const part = (i + 1) / count;
    const now = from.away + (away - from.away) * Math.min(1, part * 3);
    return {
      kind: 'go',
      ...spot(from.angle + turned * part, i === count - 1 ? away : now),
      last: i === count - 1,
    };
  });
}

export function begin(w: Wanderer, move: Move) {
  const from = { angle: Math.atan2(w.x, w.y), away: Math.hypot(w.x, w.y) };
  const face: Step = {
    kind: 'face',
    heading: () => Math.atan2(-w.x, -w.y),
  };
  // Whatever is next, first he comes down.
  const plan: Step[] = w.climbing ? [{ kind: 'climb', up: false }] : [];
  if (w.climbing) from.away = 2;
  if (move === 'walk') {
    // Away from the loose stone first, and nearly all the way back to it.
    plan.push(...route(from, -Math.PI * 2, ROUND), face);
  } else if (move === 'push') {
    const { x, y } = w.loose;
    const at = Math.atan2(x, y);
    const away = Math.hypot(x, y);
    // Along a ring round the pile, a little inwards, from the nearer side.
    const side = arc(at - from.angle) < 0 ? -1 : 1;
    const way = at + side * (Math.PI / 2 + 0.2);
    const [wx, wy] = [Math.sin(way), Math.cos(way)];
    const start = { x: x - wx * 0.6, y: y - wy * 0.6 };
    const there = Math.atan2(start.x, start.y);
    plan.push(
      ...route(
        from,
        arc(there - from.angle),
        Math.max(2.1, Math.hypot(start.x, start.y)),
      ),
      { kind: 'face', heading: () => Math.atan2(x - w.x, y - w.y) },
      { kind: 'go', x, y, last: true },
    );
    if (away > FURTHEST - 0.5) plan.pop();
  } else if (!w.climbing) {
    plan.push(face, { kind: 'climb', up: true });
  }
  w.plan = plan;
}

// One step in time, and what it leaves in the sand. While he may not play, he
// stays as he is.
export function wander(
  w: Wanderer,
  playing: boolean,
  pile: Pile,
  passed: number,
): Mark[] {
  const marks: Mark[] = [];
  const dt = Math.min(passed, 0.05);
  const soon = (rate: number) => 1 - Math.exp(-dt * rate);
  const step = playing ? w.plan[0] : undefined;
  let ahead = 0;
  if (step?.kind === 'climb') {
    ahead = step.up ? 1 : -1;
    if (step.up ? w.z >= SUMMIT : !w.climbing) {
      w.plan.shift();
      ahead = 0;
    }
  } else if (step) {
    const wanted =
      step.kind === 'face'
        ? step.heading()
        : Math.atan2(step.x - w.x, step.y - w.y);
    const off = arc(wanted - w.heading);
    w.heading += off * soon(TURN);
    if (step.kind === 'face') {
      if (Math.abs(off) < 0.04) w.plan.shift();
    } else {
      // He slows down for a sharp turn.
      ahead = Math.max(0, Math.cos(off)) ** 2;
      const left = Math.hypot(step.x - w.x, step.y - w.y);
      const near = w.loose.vx || w.loose.vy;
      if (left < (step.last ? 0.08 : 0.35) || (step.last && near && left < 0.5))
        w.plan.shift();
    }
  }
  w.speed += (ahead - w.speed) * soon(12);
  if (Math.abs(ahead - w.speed) < 0.01) w.speed = ahead;

  if (w.climbing && !pile.settled) {
    // The pile drifts: he holds on to the stone he is on.
    if (!w.ride) {
      const middle = w.z + 0.05;
      const gaps = PILE.map(({ rest }) => Math.abs(rest[2] - middle));
      const stone = gaps.indexOf(Math.min(...gaps));
      const at = pile.places.slice(stone * 3, stone * 3 + 3);
      w.ride = {
        stone,
        at: into(pile.turns, stone, [w.x - at[0], w.y - at[1], w.z - at[2]]),
      };
    }
    const { stone, at } = w.ride;
    [w.x, w.y, w.z] = out(pile.turns, stone, at).map((v, i) =>
      Math.max(i === 2 ? 0 : -1e3, v + pile.places[stone * 3 + i]),
    );
    w.speed = 0;
  } else if (w.climbing) {
    w.ride = null;
    const angle = Math.atan2(w.x, w.y);
    w.z = Math.min(SUMMIT, w.z + w.speed * CLIMB * dt);
    w.walked += Math.abs(w.speed) * CLIMB * dt;
    // Outside the widest part his body spans, or he would sink into it.
    const wide =
      Math.max(
        ...[0.05, 0.4, 0.75, 1.1].map((part) =>
          reachAt(pile, angle, Math.max(w.z + part * PERSON.tall, 0.25)),
        ),
      ) + 0.06;
    const wanted = w.z > SUMMIT - 0.03 ? 0.01 : wide;
    w.reach += (wanted - w.reach) * soon(wanted > w.reach ? 24 : 9);
    w.x = Math.sin(angle) * w.reach;
    w.y = Math.cos(angle) * w.reach;
    // He faces the stone.
    w.heading += arc(angle + Math.PI - w.heading) * soon(8);
    if (w.z <= 0) {
      w.z = 0;
      w.climbing = false;
      w.x = Math.sin(angle) * (wide + ROOM);
      w.y = Math.cos(angle) * (wide + ROOM);
    }
  } else {
    const stride = w.speed * PACE * dt;
    const [fx, fy] = [Math.sin(w.heading), Math.cos(w.heading)];
    w.x += fx * stride;
    w.y += fy * stride;
    const far = Math.hypot(w.x, w.y);
    if (far > FURTHEST) {
      w.x *= FURTHEST / far;
      w.y *= FURTHEST / far;
    }
    const wide = pile.settled
      ? reachAt(pile, Math.atan2(w.x, w.y), 0.3) + ROOM
      : 2;
    if (far < wide) {
      if (pile.settled && step?.kind === 'climb' && step.up) {
        w.climbing = true;
        w.reach = far;
        w.z = 0.01;
      }
      w.x *= wide / far;
      w.y *= wide / far;
    }
    const before = Math.floor(w.walked / STRIDE);
    w.walked += Math.abs(stride);
    const now = Math.floor(w.walked / STRIDE);
    if (now > before) {
      const side = (now % 2 ? 1 : -1) * 0.045;
      marks.push({
        kind: 'foot',
        x: w.x + fy * side,
        y: w.y - fx * side,
        heading: w.heading,
      });
    }
  }

  // The loose stone rolls off when he walks into it.
  const { loose } = w;
  const [lx, ly] = [loose.x - w.x, loose.y - w.y];
  const near = Math.hypot(lx, ly);
  if (w.z < 0.1 && near < LOOSE.radius + 0.08 && near > 0 && w.speed) {
    const push = PACE * 1.7;
    loose.vx = (lx / near) * push;
    loose.vy = (ly / near) * push;
  }
  if (loose.vx || loose.vy) {
    loose.x += loose.vx * dt;
    loose.y += loose.vy * dt;
    const slowed = Math.exp(-dt * 1.5);
    loose.vx *= slowed;
    loose.vy *= slowed;
    const far = Math.hypot(loose.x, loose.y);
    const [nx, ny] = [loose.x / far, loose.y / far];
    const wall = far < 1.85 ? 1 : far > FURTHEST ? -1 : 0;
    const speed = loose.vx * nx + loose.vy * ny;
    if (wall && speed * wall < 0) {
      loose.vx -= 1.6 * speed * nx;
      loose.vy -= 1.6 * speed * ny;
    }
    if (Math.hypot(loose.vx, loose.vy) < 0.04) loose.vx = loose.vy = 0;
    marks.push({
      kind: 'roll',
      x: loose.x,
      y: loose.y,
      heading: Math.atan2(loose.vx, loose.vy),
    });
  }
  return marks;
}

export const isMoving = (w: Wanderer) =>
  w.speed !== 0 || w.loose.vx !== 0 || w.loose.vy !== 0;
