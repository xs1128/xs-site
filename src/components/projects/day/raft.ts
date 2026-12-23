import { LETTERS } from '../sand-mark';
import { clamp, mix, seededRandom } from './math';
import { LETTER } from './measures';

const EDGE_SHARE = 0.3;
const NEVER_CALLED = 0.92;
const MAX_STEP = 0.05;
const STILL_SPEED = 0.004;

export interface Stir {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface RaftMoment {
  letterPull: readonly [number, number];
  growth: number;
  clock: number;
  stirs: readonly Stir[];
}

export interface Raft {
  leaves: Float32Array;
  luck: Float32Array;
  step(seconds: number, moment: RaftMoment): boolean;
  splash(x: number, y: number): void;
}

const isInside = (outline: readonly number[], x: number, y: number) => {
  let inside = false;
  for (let i = 0, j = outline.length - 2; i < outline.length; j = i, i += 2) {
    const [ax, ay] = [outline[i], outline[i + 1]];
    const [bx, by] = [outline[j], outline[j + 1]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax)
      inside = !inside;
  }
  return inside;
};

function spreadAlongEdge(
  outline: readonly number[],
  count: number,
  random: () => number,
) {
  const points = outline.length / 2;
  const corner = (i: number) => {
    const at = (i % points) * 2;
    return [outline[at], outline[at + 1]] as const;
  };
  const lengths = [0];
  for (let i = 0; i < points; i++) {
    const [ax, ay] = corner(i);
    const [bx, by] = corner(i + 1);
    lengths.push(lengths[i] + Math.hypot(bx - ax, by - ay));
  }
  let side = 0;
  return Array.from({ length: count }, (_, k) => {
    const along = (lengths[points] * (k + random() * 0.6)) / count;
    while (lengths[side + 1] < along) side++;
    const [ax, ay] = corner(side);
    const [bx, by] = corner(side + 1);
    const t =
      (along - lengths[side]) / (lengths[side + 1] - lengths[side] || 1);
    return [mix(ax, bx, t) * 0.965, mix(ay, by, t) * 0.975];
  });
}

function spreadInside(
  { outline, width, height }: (typeof LETTERS)[number],
  count: number,
  random: () => number,
) {
  let found: number[][] = [];
  let spacing = Math.sqrt((width * height) / count);
  while (found.length < count) {
    found = [];
    for (let y = -height / 2; y < height / 2; y += spacing)
      for (let x = -width / 2; x < width / 2; x += spacing) {
        const point = [x + random() * spacing, y + random() * spacing];
        if (isInside(outline, point[0], point[1])) found.push(point);
      }
    spacing *= 0.93;
  }
  return found;
}

function shuffle<T>(list: T[], random: () => number) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function spellLetters(count: number): Float32Array[] {
  const random = seededRandom(1609);
  return LETTERS.map((letter, i) => {
    const { outline, width, height } = letter;
    const side = i === 0 ? 1 : -1;
    const onEdge = Math.round(count * EDGE_SHARE);
    const points = [
      ...spreadAlongEdge(outline, onEdge, random),
      ...spreadInside(letter, count - onEdge, random),
    ];
    return new Float32Array(
      shuffle(points, random)
        .slice(0, count)
        .flatMap(([x, y]) => [
          side * LETTER.offsetX + (x / width) * LETTER.width,
          LETTER.y - (y / height) * LETTER.depth,
        ]),
    );
  });
}

export function createRaft(letters: readonly Float32Array[]): Raft {
  const random = seededRandom(27);
  const count = letters[0].length / 2;
  const leaves = new Float32Array(count * 4);
  const luck = new Float32Array(count * 2);
  const velocity = new Float32Array(count * 2);
  const drift = new Float32Array(count * 2);

  for (let i = 0; i < count; i++) {
    const turn = random() * 2 * Math.PI;
    const away = 1.5 + 6.2 * random() ** 1.25;
    drift.set(
      [Math.sin(turn) * away * 1.25, Math.cos(turn) * away * 0.85 - 0.6],
      i * 2,
    );
  }
  for (let i = 0; i < count; i++) {
    leaves.set([drift[i * 2], drift[i * 2 + 1], random() * 6.283, 0], i * 4);
    luck.set([random(), random()], i * 2);
  }

  const step: Raft['step'] = (
    seconds,
    { letterPull, growth, clock, stirs },
  ) => {
    const dt = Math.min(seconds, MAX_STEP);
    const pull = Math.max(...letterPull);
    const goal = letters[letterPull[0] >= letterPull[1] ? 0 : 1];
    const drag = Math.exp(-dt * 2.6);
    let moving = false;
    for (let i = 0; i < count; i++) {
      const vi = i * 2;
      const li = i * 4;
      const tint = luck[vi];
      const chance = luck[vi + 1];
      const called =
        chance > NEVER_CALLED ? 0 : clamp(pull * 1.6 - chance * 0.65);
      const t = clock * (0.1 + 0.1 * tint) + chance * 30;
      const loose = 1 - called;
      const homeX = drift[vi] + Math.sin(t) * 0.35 * loose;
      const homeY = drift[vi + 1] + Math.cos(t * 0.8) * 0.25 * loose;
      const stiffness = (2.2 + 3.2 * called) * dt;
      let vx = velocity[vi];
      let vy = velocity[vi + 1];
      vx += (mix(homeX, goal[vi], called) - leaves[li]) * stiffness;
      vy += (mix(homeY, goal[vi + 1], called) - leaves[li + 1]) * stiffness;
      for (const stir of stirs) {
        const dx = leaves[li] - stir.x;
        const dy = leaves[li + 1] - stir.y;
        const near = Math.exp(-(dx * dx + dy * dy) / 0.55) * dt;
        if (near < 0.01 * dt) continue;
        const speed = Math.min(6, Math.hypot(stir.vx, stir.vy));
        const away = Math.hypot(dx, dy) || 1;
        const ox = (dx / away) * speed;
        const oy = (dy / away) * speed;
        vx += near * (stir.vx * 3.4 + ox * 5 - oy * 2.4);
        vy += near * (stir.vy * 3.4 + oy * 5 + ox * 2.4);
      }
      vx *= drag;
      vy *= drag;
      velocity[vi] = vx;
      velocity[vi + 1] = vy;
      leaves[li] += vx * dt;
      leaves[li + 1] += vy * dt;
      leaves[li + 2] += (vx - vy) * dt * (1.5 + chance * 2);
      const fallen = clamp((growth * 2.2 - chance * 0.95) * 5);
      leaves[li + 3] = fallen * (0.095 + 0.07 * tint);
      if (Math.abs(vx) + Math.abs(vy) > STILL_SPEED) moving = true;
    }
    return moving;
  };

  const splash: Raft['splash'] = (x, y) => {
    for (let i = 0; i < count; i++) {
      const dx = leaves[i * 4] - x;
      const dy = leaves[i * 4 + 1] - y;
      const away = Math.hypot(dx, dy) || 1;
      const push = (4.2 * Math.exp(-(away * away) / 1.6)) / away;
      velocity[i * 2] += dx * push;
      velocity[i * 2 + 1] += dy * push;
    }
  };

  return { leaves, luck, step, splash };
}
