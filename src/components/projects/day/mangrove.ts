import {
  add,
  clamp,
  cross,
  dot,
  length,
  mix,
  normalize,
  seededRandom,
  subtract,
  type Vec3,
} from './math';

const { PI, cos, hypot, max, min, round, sin, sqrt } = Math;

const SEED = 20260227;
const SEGMENT = 0.09;
const TWIG_STEP = 0.085;
const TWIG_ROUNDS = 90;
const TWIG_REACH = 0.13;
const TWIG_WIDTH = 0.0068;
const PIPE_EXPONENT = 2.15;
const STILT_ROOTS = 17;
const HANGING_ROOTS = 15;
const NO_CLOUD = -1;

const CLOUDS: {
  center: Vec3;
  size: Vec3;
  trunkHeight: number;
  born: number;
}[] = [
  {
    center: [-0.3, 0.1, 5.05],
    size: [1.55, 1.2, 0.46],
    trunkHeight: 1,
    born: -0.12,
  },
  {
    center: [1.8, -0.1, 4.5],
    size: [1.4, 1.05, 0.4],
    trunkHeight: 0.9,
    born: 0.14,
  },
  {
    center: [-2.2, 0.15, 4.2],
    size: [1.4, 1.05, 0.38],
    trunkHeight: 0.8,
    born: 0.22,
  },
  {
    center: [0.35, 1.35, 4.4],
    size: [1.3, 0.9, 0.34],
    trunkHeight: 0.95,
    born: 0.32,
  },
  {
    center: [3.25, 0.2, 3.5],
    size: [1.2, 0.85, 0.31],
    trunkHeight: 0.72,
    born: 0.42,
  },
  {
    center: [0.75, -1.35, 3.78],
    size: [0.95, 0.7, 0.27],
    trunkHeight: 0.82,
    born: 0.5,
  },
  {
    center: [-3.55, -0.2, 3.08],
    size: [1.05, 0.75, 0.27],
    trunkHeight: 0.62,
    born: 0.56,
  },
  {
    center: [-1.15, -1.25, 3.55],
    size: [0.72, 0.56, 0.22],
    trunkHeight: 0.7,
    born: 0.62,
  },
];

const TRUNK: { point: Vec3; width: number }[] = [
  { point: [0.1, 0, 0.62], width: 0.13 },
  { point: [0.02, 0.02, 1.0], width: 0.2 },
  { point: [0.2, 0.05, 1.45], width: 0.225 },
  { point: [0.42, 0.04, 1.9], width: 0.2 },
  { point: [0.3, -0.04, 2.35], width: 0.185 },
  { point: [-0.05, -0.05, 2.7], width: 0.175 },
  { point: [-0.22, 0, 3.1], width: 0.15 },
  { point: [-0.05, 0.04, 3.55], width: 0.11 },
];

interface Joint {
  position: Vec3;
  parent: number;
  width: number;
  born: number;
  cloud: number;
}

interface Growth {
  joints: Joint[];
  random: () => number;
  jitter: () => number;
}

interface Goal {
  position: Vec3;
  nearest: number;
  distanceSquared: number;
}

type Along = (t: number) => number;

export const WOOD_LAYOUT = [
  ['middle', 3],
  ['offset', 3],
  ['normal', 3],
  ['skin', 3],
] as const;
export const LEAF_LAYOUT = [
  ['home', 3],
  ['stalk', 3],
  ['facing', 3],
  ['traits', 3],
] as const;
export const BUD_LAYOUT = [['bud', 2]] as const;

export interface Mangrove {
  wood: Float32Array;
  faces: Uint32Array;
  leaves: Float32Array;
  buds: Float32Array;
}

function catmullRom([a, b, c, d]: Vec3[], t: number): Vec3 {
  const axis = (k: number) =>
    0.5 *
    (2 * b[k] +
      (c[k] - a[k]) * t +
      (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
      (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
  return [axis(0), axis(1), axis(2)];
}

function growAlong(
  { joints }: Growth,
  parent: number,
  points: Vec3[],
  width: Along,
  born: Along,
  cloud = NO_CLOUD,
) {
  const grown: number[] = [];
  const last = points.length - 1;
  for (let i = 0; i < last; i++) {
    const controls = [i - 1, i, i + 1, i + 2].map(
      (n) => points[clamp(n, 0, last)],
    );
    const steps = max(
      2,
      round(length(subtract(controls[2], controls[1])) / SEGMENT),
    );
    for (let n = i || parent >= 0 ? 1 : 0; n <= steps; n++) {
      const t = n / steps;
      const along = (i + t) / last;
      const position = catmullRom(controls, t);
      parent =
        joints.push({
          position,
          parent,
          width: width(along),
          born: born(along),
          cloud,
        }) - 1;
      grown.push(parent);
    }
  }
  return grown;
}

function growTrunk(growth: Growth) {
  const last = TRUNK.length - 1;
  return growAlong(
    growth,
    -1,
    TRUNK.map(({ point }) => point),
    (t) => {
      const n = min(last - 1, Math.floor(t * last));
      return mix(TRUNK[n].width, TRUNK[n + 1].width, t * last - n);
    },
    () => 0,
  );
}

function growLimbs(growth: Growth, jointOnTrunk: (height: number) => number) {
  const { joints, random, jitter } = growth;
  return CLOUDS.map(({ center, size, trunkHeight, born }, cloud) => {
    const start = jointOnTrunk(trunkHeight);
    const from = joints[start].position;
    const out = subtract(center, from);
    const swing = (random() - 0.5) * 0.5;
    const limb = growAlong(
      growth,
      start,
      [
        from,
        add(from, [
          out[0] * 0.3 - out[1] * swing,
          out[1] * 0.3 + out[0] * swing,
          out[2] * 0.52 + 0.1,
        ]),
        add(from, [
          out[0] * 0.66,
          out[1] * 0.66 + jitter() * 0.12,
          out[2] * 0.62 - 0.08 * hypot(out[0], out[1]),
        ]),
        add(center, [out[0] * -0.08, out[1] * -0.08, -size[2] * 1.05]),
      ],
      () => 0.012,
      (t) => born + t * 0.05,
      cloud,
    );
    const count = round(150 * size[0] * size[1]) + 60;
    const goals = Array.from({ length: count }, (): Goal => {
      const [turn, r] = [random() * 2 * PI, sqrt(random())];
      const dome = sqrt(1 - r * r) * random() ** 0.6;
      const lumps =
        1 + 0.16 * sin(turn * 3 + cloud) + 0.1 * sin(turn * 5 + 2 * cloud);
      return {
        position: [
          center[0] + cos(turn) * r * size[0] * lumps,
          center[1] + sin(turn) * r * size[1] * lumps,
          center[2] + (dome * 1.5 - 0.55 - 0.25 * r * r) * size[2],
        ],
        nearest: -1,
        distanceSquared: Infinity,
      };
    });
    return { limb, goals };
  });
}

function growTwigs(
  { joints, jitter }: Growth,
  clouds: ReturnType<typeof growLimbs>,
) {
  const measure = (goals: Goal[], fresh: number[]) => {
    for (const goal of goals)
      for (const n of fresh) {
        const [gx, gy, gz] = goal.position;
        const [x, y, z] = joints[n].position;
        const distanceSquared = (gx - x) ** 2 + (gy - y) ** 2 + (gz - z) ** 2;
        if (distanceSquared < goal.distanceSquared) {
          goal.nearest = n;
          goal.distanceSquared = distanceSquared;
        }
      }
  };
  let open = clouds.map(({ goals }) => goals);
  clouds.forEach(({ limb, goals }) => measure(goals, limb));
  for (let i = 0; i < TWIG_ROUNDS && open.some((goals) => goals.length); i++) {
    open = open.map((goals, cloud) => {
      const pull = new Map<number, Vec3>();
      for (const { position, nearest } of goals)
        pull.set(
          nearest,
          add(
            pull.get(nearest) ?? [0, 0, 0],
            normalize(subtract(position, joints[nearest].position)),
          ),
        );
      const fresh = [...pull].map(([parent, way]) => {
        const { position, born } = joints[parent];
        const step = normalize(
          add(normalize(way), [
            jitter() * 0.45,
            jitter() * 0.45,
            jitter() * 0.3 + 0.05,
          ]),
        );
        return (
          joints.push({
            position: add(position, step, TWIG_STEP),
            parent,
            width: 0,
            born: born + 0.012,
            cloud,
          }) - 1
        );
      });
      measure(goals, fresh);
      return goals.filter(
        ({ distanceSquared }) => distanceSquared >= TWIG_REACH ** 2,
      );
    });
  }
}

function thickenToLoad(joints: Joint[]) {
  const load = new Float32Array(joints.length);
  for (let i = joints.length - 1; i >= 0; i--) {
    const joint = joints[i];
    load[i] ||= TWIG_WIDTH ** PIPE_EXPONENT;
    joint.width = max(joint.width, load[i] ** (1 / PIPE_EXPONENT));
    if (joint.parent >= 0) load[joint.parent] += load[i];
  }
}

function growStiltRoots(
  growth: Growth,
  jointOnTrunk: (height: number) => number,
) {
  const { joints, random, jitter } = growth;
  const root = (
    parent: number,
    turn: number,
    reach: number,
    width: number,
    born: number,
    forks: number,
  ) => {
    const from = joints[parent].position;
    const across: Vec3 = [
      cos(turn) * reach - from[0],
      sin(turn) * reach - from[1],
      0,
    ];
    const [ox, oy] = normalize(across);
    const far = length(across);
    const bend = jitter() * 0.16;
    const point = (r: number, z: number, side = 0): Vec3 => [
      from[0] + ox * far * r - oy * side,
      from[1] + oy * far * r + ox * side,
      z,
    ];
    const arch = min(0.16, far * 0.1);
    const grown = growAlong(
      growth,
      parent,
      [
        from,
        point(0.3, from[2] + arch * 0.8, bend * 0.5),
        point(0.62, from[2] * 0.84 + arch * 0.4, bend),
        point(0.88, from[2] * 0.42, bend * 0.8),
        point(1, -0.42, bend * 0.3),
      ],
      (t) => width * mix(1.15, 0.72, t) * (1 + 3 * max(0, 0.16 - t)),
      (t) => born + t * 0.12,
    );
    for (let i = 0; i < forks; i++)
      root(
        grown[round(grown.length * mix(0.36, 0.66, random()))],
        turn + (i % 2 ? 1 : -1) * mix(0.22, 0.6, random()),
        reach * mix(0.92, 1.16, random()),
        width * mix(0.5, 0.68, random()),
        min(0.86, born + 0.14 + random() * 0.2),
        0,
      );
  };
  for (let i = 0; i < STILT_ROOTS; i++) {
    const height = ((i * 7) % STILT_ROOTS) / (STILT_ROOTS - 1);
    root(
      jointOnTrunk(mix(0.02, 0.36, height ** 1.2)),
      i * 2.399 + jitter() * 0.3,
      mix(0.62, 1.72, height) * mix(0.88, 1.08, random()),
      mix(0.042, 0.066, random()),
      i < 6 ? 0 : (i - 5) * 0.06,
      height > 0.25 ? (random() < 0.55 ? 2 : 1) : 0,
    );
  }
}

function growHangingRoots(growth: Growth, limbs: number[]) {
  const { joints, random, jitter } = growth;
  for (let i = 0; i < HANGING_ROOTS; i++) {
    const start = limbs[Math.floor(random() * limbs.length)];
    const { position, born } = joints[start];
    const [x, y, z] = position;
    if (hypot(x, y) < 0.75 || z < 2.3) continue;
    const end = random() < 0.4 ? -0.4 : mix(0.9, 2.2, random());
    const lean = jitter() * 0.14;
    growAlong(
      growth,
      start,
      [
        position,
        [x + lean * 0.4, y, mix(z, end, 0.35)],
        [x + lean * 1.4, y + lean, mix(z, end, 0.7)],
        [x + lean, y + lean, end],
      ],
      (t) => mix(0.014, end < 0 ? 0.017 : 0.005, t),
      (t) => min(0.9, born + 0.12 + t * 0.12),
    );
  }
}

function linkThickestChildren(joints: Joint[]) {
  const next = new Int32Array(joints.length).fill(-1);
  joints.forEach(({ parent, width, cloud }, i) => {
    if (parent < 0) return;
    const bearer = joints[parent];
    const branchesOff =
      cloud === NO_CLOUD &&
      bearer.cloud === NO_CLOUD &&
      bearer.parent !== i - 2 &&
      i !== parent + 1;
    if (branchesOff) return;
    if (next[parent] < 0 || width > joints[next[parent]].width)
      next[parent] = i;
  });
  return next;
}

const sidesFor = (width: number) =>
  width > 0.1 ? 22 : width > 0.035 ? 9 : width > 0.014 ? 6 : 4;

function skin({ joints, random }: Growth) {
  const next = linkThickestChildren(joints);
  const wood: number[] = [];
  const faces: number[] = [];
  joints.forEach(({ parent }, first) => {
    if (parent >= 0 && next[parent] === first) return;
    const chain = parent >= 0 ? [parent] : [];
    for (let n = first; n >= 0; n = next[n]) chain.push(n);
    if (chain.length < 2) return;
    const last = chain.length - 1;
    const sides = sidesFor(joints[chain[1]].width);
    let side: Vec3 = [1, 0, 0];
    let along = random() * 9;
    chain.forEach((n, k) => {
      const { position, born } = joints[n];
      const width =
        k === 0 && parent >= 0 ? joints[chain[1]].width : joints[n].width;
      const way = normalize(
        subtract(
          joints[chain[min(last, k + 1)]].position,
          joints[chain[max(0, k - 1)]].position,
        ),
      );
      if (Math.abs(dot(side, way)) > 0.95) side = [0, 1, 0];
      side = normalize(add(side, way, -dot(side, way)));
      const other = cross(way, side);
      if (k) along += length(subtract(position, joints[chain[k - 1]].position));
      const ring = wood.length / 12;
      const taper = k === last ? 0.35 : 1;
      const flutes = width > 0.09 ? min(0.17, (width - 0.09) * 1.7) : 0;
      const wraps = max(2, round(width * 60));
      for (let s = 0; s <= sides; s++) {
        const turn = (s / sides) * 2 * PI;
        const [c, d] = [cos(turn), sin(turn)];
        const wide = turn * 3 + along * 2.3;
        const fine = turn * 5 - along * 3.1;
        const swell = 1 + flutes * (sin(wide) + 0.55 * sin(fine));
        const slope = flutes * (3 * cos(wide) + 2.75 * cos(fine));
        const out = add([side[0] * c, side[1] * c, side[2] * c], other, d);
        const around = add(
          [-side[0] * d, -side[1] * d, -side[2] * d],
          other,
          c,
        );
        const normal = normalize(add(out, around, -slope / swell));
        const radius = width * swell * taper;
        wood.push(...position);
        wood.push(out[0] * radius, out[1] * radius, out[2] * radius);
        wood.push(...normal, along, (s / sides) * wraps, born);
        if (k && s < sides) {
          const a = ring + s;
          const b = a - sides - 1;
          faces.push(b, b + 1, a, a, b + 1, a + 1);
        }
      }
    });
  });
  return { wood: new Float32Array(wood), faces: new Uint32Array(faces) };
}

function shelterAt(point: Vec3, cloud: number, offset: Vec3) {
  let shelter =
    mix(0.2, 1, clamp((offset[2] + 0.75) / 1.25)) *
    mix(0.78, 1, min(1, hypot(offset[0], offset[1])));
  CLOUDS.forEach(({ center, size }, k) => {
    if (k === cloud || center[2] < point[2] + 0.2) return;
    const over = hypot(
      (point[0] - center[0]) / size[0],
      (point[1] - center[1]) / size[1],
    );
    if (over < 1.1) shelter *= mix(0.84, 1, over / 1.1);
  });
  return shelter;
}

function sproutLeaves(
  { joints, random, jitter }: Growth,
  tips: number[],
  count: number,
) {
  const leaves = new Float32Array(count * 12);
  const buds = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const { position, parent, cloud, born } =
      joints[tips[Math.floor(random() * tips.length)]];
    const { center, size } = CLOUDS[cloud];
    const twig = normalize(subtract(position, joints[parent].position));
    const home = add(position, [
      jitter() * 0.07,
      jitter() * 0.07,
      jitter() * 0.045,
    ]);
    const stalk = normalize(
      add(
        [jitter() * 1.25, jitter() * 1.25, jitter() * 0.75 + 0.12],
        twig,
        0.7,
      ),
    );
    const offset: Vec3 = [
      (home[0] - center[0]) / size[0],
      (home[1] - center[1]) / size[1],
      (home[2] - center[2]) / size[2],
    ];
    const cloudNormal = normalize([
      offset[0] * 0.75,
      offset[1] * 0.75,
      offset[2] * 0.6 + 0.62,
    ]);
    const facing = normalize(
      add(cloudNormal, [jitter(), jitter(), jitter()], 0.55),
    );
    const shelter = max(shelterAt(home, cloud, offset), 0.3 + 0.1 * random());
    leaves.set([...home, ...stalk, ...facing], i * 12);
    leaves.set([mix(0.085, 0.15, random()), random(), shelter], i * 12 + 9);
    buds.set([min(0.93, born + 0.03 + random() * 0.09), random()], i * 2);
  }
  return { leaves, buds };
}

export function growMangrove(leafCount: number): Mangrove {
  const random = seededRandom(SEED);
  const growth: Growth = {
    joints: [],
    random,
    jitter: () => random() + random() - 1,
  };
  const trunk = growTrunk(growth);
  const jointOnTrunk = (height: number) =>
    trunk[round(min(1, height) * (trunk.length - 1))];
  const clouds = growLimbs(growth, jointOnTrunk);
  growTwigs(growth, clouds);
  thickenToLoad(growth.joints);
  const tips = growth.joints.flatMap(({ cloud, width }, i) =>
    cloud !== NO_CLOUD && width < 0.0125 ? [i] : [],
  );
  growStiltRoots(growth, jointOnTrunk);
  growHangingRoots(
    growth,
    clouds.flatMap(({ limb }) => limb),
  );
  return { ...skin(growth), ...sproutLeaves(growth, tips, leafCount) };
}
