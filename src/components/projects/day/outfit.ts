import { createHem, createRibbon } from './cloth';
import {
  add,
  cross,
  dot,
  frameOf,
  mix,
  mixFrames,
  mixVec3,
  normalize,
  smoothstep,
  subtract,
  within,
  type Frame,
  type Vec3,
} from './math';
import { PERSON } from './measures';
import { cutPatches, type Patch, type PatchPlan } from './patches';
import type { Arm, Leg, Skeleton } from './skeleton';

const { cos, exp, max, min, sin } = Math;
const { height } = PERSON;

export const MATERIALS = [
  'coat',
  'sleeve',
  'trousers',
  'boots',
  'skin',
  'face',
  'hair',
  'scarf',
  'hat',
  'band',
] as const;
type Material = (typeof MATERIALS)[number];

type Row = readonly number[];

const COAT_ROWS: readonly Row[] = [
  [0.32, 0.036, 0.034, 0.038],
  [0.304, 0.05, 0.041, 0.047],
  [0.29, 0.073, 0.047, 0.054],
  [0.27, 0.093, 0.054, 0.061],
  [0.232, 0.096, 0.065, 0.063],
  [0.175, 0.09, 0.066, 0.054],
  [0.12, 0.081, 0.061, 0.05],
  [0.06, 0.086, 0.064, 0.06],
  [0.005, 0.094, 0.069, 0.071],
];
const SLEEVE_ROWS: readonly Row[] = [
  [-0.034, 0.0004],
  [-0.031, 0.016],
  [-0.02, 0.029],
  [0.002, 0.037],
  [0.035, 0.04],
  [0.08, 0.04],
  [0.13, 0.037],
  [0.165, 0.036],
  [0.2, 0.035],
  [0.25, 0.034],
  [0.3, 0.035],
  [0.312, 0.035],
  [0.31, 0.02],
];
const HAND_ROWS: readonly Row[] = [
  [-0.012, 0.014, 0.011],
  [0.014, 0.017, 0.012],
  [0.038, 0.021, 0.012],
  [0.058, 0.019, 0.01],
  [0.078, 0.015, 0.008],
  [0.09, 0.006, 0.004],
];
const TROUSER_ROWS: readonly Row[] = [
  [0.125, 0.028],
  [0.15, 0.042],
  [0.18, 0.045],
  [0.225, 0.042],
  [0.262, 0.04],
  [0.31, 0.039],
  [0.36, 0.035],
];
const SHAFT_ROWS: readonly Row[] = [
  [-0.158, 0.03],
  [-0.162, 0.041],
  [-0.15, 0.041],
  [-0.1, 0.038],
  [-0.045, 0.031],
  [-0.005, 0.029],
];
const SOLE_ROWS: readonly Row[] = [
  [-0.039, 0.002, 0.02, 0.024],
  [-0.0385, 0.012, 0.01, 0.036],
  [-0.033, 0.022, 0.001, 0.047],
  [-0.012, 0.028, 0, 0.066],
  [0.022, 0.028, 0, 0.062],
  [0.055, 0.032, 0, 0.044],
  [0.085, 0.034, 0, 0.034],
  [0.11, 0.028, 0, 0.028],
  [0.124, 0.012, 0.004, 0.018],
];
const BALL = 0.085;
const ANKLE = 0.039;
const HEAD_ROWS: readonly Row[] = [
  [0.128, 0.008, 0.008, 0.012],
  [0.118, 0.028, 0.028, 0.036],
  [0.1, 0.039, 0.042, 0.05],
  [0.08, 0.042, 0.049, 0.054],
  [0.066, 0.041, 0.047, 0.052],
  [0.055, 0.0405, 0.048, 0.05],
  [0.046, 0.0395, 0.049, 0.045],
  [0.039, 0.0385, 0.0485, 0.041],
  [0.031, 0.036, 0.048, 0.036],
  [0.018, 0.031, 0.048, 0.026],
  [0.006, 0.022, 0.042, 0.02],
  [-0.002, 0.014, 0.026, 0.014],
];
const NECK_ROWS: readonly Row[] = [
  [0.03, 0.026],
  [0, 0.026],
  [-0.04, 0.03],
];
const HAIR_ROWS: readonly Row[] = [
  [0.1, 0.044, 0.056],
  [0.078, 0.048, 0.061],
  [0.05, 0.048, 0.057],
  [0.024, 0.045, 0.05],
  [0.002, 0.039, 0.042],
  [0, 0.034, 0.036],
];
const HAIR_FROM = Math.PI * 0.86;
const HAIR_TURN = Math.PI * 1.28;
const HAT_ROWS: readonly Row[] = [
  [0.063, 0.0004],
  [0.066, 0.024],
  [0.063, 0.038],
  [0.05, 0.047],
  [0.024, 0.0505],
  [0.002, 0.052],
  [-0.002, 0.066],
  [-0.007, 0.092],
  [-0.014, 0.116],
  [-0.0175, 0.117],
  [-0.0115, 0.092],
  [-0.006, 0.062],
  [-0.004, 0.048],
];
const BAND_ROWS: readonly Row[] = [
  [0.0195, 0.0505],
  [0.018, 0.0535],
  [0.004, 0.0545],
  [0.002, 0.052],
];
const WRAP_ROWS: readonly Row[] = [
  [0.352, 0.031],
  [0.358, 0.043],
  [0.344, 0.056],
  [0.326, 0.055],
  [0.32, 0.052],
  [0.312, 0.063],
  [0.298, 0.066],
  [0.284, 0.054],
];
const SKIRT_ROWS = 10;
const SKIRT_COLUMNS = 48;
const SKIRT_LENGTH = 0.235;
const TAIL_ROWS = 9;
const TAIL_COLUMNS = 7;
const TAIL_WIDTH = 0.02;

const plan = (
  material: Material,
  rows: number,
  columns: number,
  change: Partial<PatchPlan> = {},
): PatchPlan => ({
  material: MATERIALS.indexOf(material),
  rows,
  columns,
  closed: true,
  ...change,
});

const TAIL_LINKS = [0.029, 0.02];

const besideArms = (along: number, around: number) =>
  1 -
  0.38 *
    cos(around * 2 * Math.PI) ** 8 *
    smoothstep(0.08, 0.2, along) *
    smoothstep(0.62, 0.4, along) -
  0.3 * smoothstep(0.08, 0, along);
const underArm = (along: number, around: number) =>
  1 - 0.3 * smoothstep(0.45, 0, along) * cos(around * Math.PI) ** 2;
const underCoat = (along: number) =>
  mix(0.45, 1, smoothstep(0.45, 0.85, along));
const underHat = (along: number) => mix(0.62, 1, smoothstep(0.2, 0.62, along));
const underBrim = (along: number) => (along > 0.79 ? 0.8 : 1);

const PLANS = {
  coat: plan('coat', COAT_ROWS.length + SKIRT_ROWS, SKIRT_COLUMNS, {
    shade: besideArms,
  }),
  leftSleeve: plan('sleeve', SLEEVE_ROWS.length, 14, { shade: underArm }),
  rightSleeve: plan('sleeve', SLEEVE_ROWS.length, 14, { shade: underArm }),
  leftHand: plan('skin', HAND_ROWS.length, 10),
  rightHand: plan('skin', HAND_ROWS.length, 10),
  leftThumb: plan('skin', 4, 6),
  rightThumb: plan('skin', 4, 6),
  leftTrouser: plan('trousers', TROUSER_ROWS.length, 14, { shade: underCoat }),
  rightTrouser: plan('trousers', TROUSER_ROWS.length, 14, { shade: underCoat }),
  leftShaft: plan('boots', SHAFT_ROWS.length, 14),
  rightShaft: plan('boots', SHAFT_ROWS.length, 14),
  leftSole: plan('boots', SOLE_ROWS.length, 14),
  rightSole: plan('boots', SOLE_ROWS.length, 14),
  neck: plan('skin', NECK_ROWS.length, 12, { shade: () => 0.55 }),
  head: plan('face', HEAD_ROWS.length, 24, { shade: underHat }),
  hair: plan('hair', HAIR_ROWS.length, 16, { closed: false }),
  hat: plan('hat', HAT_ROWS.length, 32, { shade: underBrim }),
  band: plan('band', BAND_ROWS.length, 28),
  wrap: plan('scarf', WRAP_ROWS.length, 24),
  leftTail: plan('scarf', TAIL_ROWS, TAIL_COLUMNS, { closed: false }),
  rightTail: plan('scarf', TAIL_ROWS, TAIL_COLUMNS, { closed: false }),
};
type PatchName = keyof typeof PLANS;

const tall = (value: number) => value * height;
const at = (origin: Vec3, frame: Frame, x: number, y: number, z: number) =>
  add(origin, within(frame, tall(x), tall(y), tall(z)));

function alongLimb(from: Vec3, joint: Vec3, to: Vec3, soft: number) {
  const upper = subtract(joint, from);
  const lower = subtract(to, joint);
  const upperLength = Math.hypot(...upper);
  const [first, second] = [normalize(upper), normalize(lower)];
  return (distance: number): { center: Vec3; way: Vec3 } => {
    const beyond = distance - upperLength;
    const turn = smoothstep(-soft, soft, beyond);
    const onUpper = add(from, first, distance);
    const onLower = add(joint, second, beyond);
    const bend = beyond / soft;
    const isNear = Math.abs(bend) < 1;
    const center = isNear
      ? add(
          add(joint, first, (-soft * (1 - bend) ** 2) / 4),
          second,
          (soft * (1 + bend) ** 2) / 4,
        )
      : beyond < 0
        ? onUpper
        : onLower;
    return {
      center,
      way: normalize(mixVec3(first, second, turn)),
    };
  };
}

function acrossLimb(way: Vec3, ahead: Vec3) {
  const up: Vec3 = [-way[0], -way[1], -way[2]];
  const right = normalize(cross(ahead, up));
  return { right, ahead: cross(up, right) };
}

export interface Outfit {
  surface: Float32Array;
  threads: Float32Array;
  faces: Uint32Array;
  wear(skeleton: Skeleton, clock: number, seconds: number): void;
}

export function createOutfit(): Outfit {
  const { surface, threads, faces, patches } = cutPatches(Object.values(PLANS));
  const patch = Object.fromEntries(
    Object.keys(PLANS).map((name, i) => [name, patches[i]]),
  ) as Record<PatchName, Patch>;
  const hem = createHem(SKIRT_ROWS, SKIRT_COLUMNS);
  const tails = TAIL_LINKS.map((link) => createRibbon(TAIL_ROWS, tall(link)));

  const wearCoat = (
    { pelvis, neck, legs }: Skeleton,
    clock: number,
    seconds: number,
  ) => {
    const { coat } = patch;
    COAT_ROWS.forEach(([up, width, front, back], row) => {
      const share = smoothstep(0, 0.24, up);
      const frame = mixFrames(pelvis.frame, neck.frame, share);
      const center = mixVec3(
        at(pelvis.at, pelvis.frame, 0, 0, up),
        at(neck.at, neck.frame, 0, 0, up - 0.3),
        share,
      );
      const slack = tall(0.0022) * smoothstep(0.26, 0.1, up);
      coat.ring(
        row,
        {
          center,
          right: frame.right,
          ahead: frame.ahead,
          width: tall(width),
          front: tall(front),
          back: tall(back),
        },
        (angle) => slack * sin(angle * 7 + up * 40),
      );
    });
    hem.hang(
      {
        pelvis,
        legs,
        length: tall(SKIRT_LENGTH),
        width: tall(0.096),
        front: tall(0.07),
        back: tall(0.073),
      },
      clock,
      seconds,
      (row, column, x, y, z) =>
        coat.place(row + COAT_ROWS.length, column, x, y, z),
    );
    coat.smooth();
  };

  const wearSleeve = (
    { shoulder, elbow, wrist, hand, palm }: Arm,
    side: number,
    ahead: Vec3,
    [sleeve, mitten, thumb]: Patch[],
  ) => {
    const limb = alongLimb(shoulder, elbow, wrist, tall(0.036));
    SLEEVE_ROWS.forEach(([distance, radius], row) => {
      const { center, way } = limb(tall(distance));
      const crease = tall(0.0026) * exp(-(((distance - 0.17) / 0.07) ** 2));
      sleeve.ring(
        row,
        {
          center,
          ...acrossLimb(way, ahead),
          width: tall(radius),
          front: tall(radius * 1.08),
        },
        (angle) => crease * sin(angle * 2 + distance * 130),
      );
    });
    sleeve.smooth();

    const across = normalize(cross(palm, hand));
    const flat = normalize(cross(across, hand));
    HAND_ROWS.forEach(([distance, wide, thick], row) =>
      mitten.ring(row, {
        center: add(
          add(wrist, hand, tall(distance)),
          flat,
          tall(0.09 * max(0, distance) ** 1.2),
        ),
        right: across,
        ahead: flat,
        width: tall(wide),
        front: tall(thick),
      }),
    );
    mitten.smooth();
    const thumbWay = normalize(add(hand, across, side * 0.85));
    [
      [0.004, 0.008],
      [0.022, 0.0085],
      [0.038, 0.007],
      [0.047, 0.003],
    ].forEach(([distance, radius], row) =>
      thumb.ring(row, {
        center: add(
          add(add(wrist, hand, tall(0.008)), across, tall(side * 0.008)),
          thumbWay,
          tall(distance),
        ),
        ...acrossLimb(thumbWay, flat),
        width: tall(radius),
        front: tall(radius),
      }),
    );
    thumb.smooth();
  };

  const wearBoot = (
    { hip, knee, ankle, heading, heelRise }: Leg,
    [trouser, shaft, sole]: Patch[],
  ) => {
    const level = frameOf(heading);
    const limb = alongLimb(hip, knee, ankle, tall(0.07));
    const legLength =
      Math.hypot(...subtract(knee, hip)) + Math.hypot(...subtract(ankle, knee));
    TROUSER_ROWS.forEach(([distance, radius], row) => {
      const { center, way } = limb(tall(distance));
      trouser.ring(
        row,
        {
          center,
          ...acrossLimb(way, level.ahead),
          width: tall(radius),
          front: tall(radius),
          back: tall(radius * 1.12),
        },
        (angle) => tall(0.0018) * sin(angle * 3 + distance * 90),
      );
    });
    trouser.smooth();
    SHAFT_ROWS.forEach(([distance, radius], row) => {
      const { center, way } = limb(legLength + tall(distance));
      shaft.ring(row, {
        center,
        ...acrossLimb(way, level.ahead),
        width: tall(radius),
        front: tall(radius),
        back: tall(radius * 1.1),
      });
    });
    shaft.smooth();

    const tipped = frameOf(heading, heelRise);
    const toes = frameOf(heading, max(0, heelRise) * 0.25 + min(0, heelRise));
    const ball = at(ankle, tipped, 0, BALL, -ANKLE);
    SOLE_ROWS.forEach(([along, wide, low, high], row) => {
      const middle = (low + high) / 2;
      const past = smoothstep(BALL - 0.012, BALL + 0.016, along);
      const frame = mixFrames(tipped, toes, past);
      sole.ring(row, {
        center: at(ball, frame, 0, along - BALL, middle),
        right: frame.right,
        ahead: frame.up,
        width: tall(wide),
        front: tall(high - middle),
      });
    });
    sole.smooth();
  };

  const wearHead = ({ head, neck }: Skeleton) => {
    const { at: origin, frame } = head;
    NECK_ROWS.forEach(([up, radius], row) =>
      patch.neck.ring(row, {
        center: mixVec3(
          at(origin, frame, 0, -0.004, up),
          at(neck.at, neck.frame, 0, -0.004, up + 0.045),
          row / 2,
        ),
        right: frame.right,
        ahead: frame.ahead,
        width: tall(radius),
        front: tall(radius),
      }),
    );
    patch.neck.smooth();
    HEAD_ROWS.forEach(([up, width, front, back], row) => {
      const nose = 0.009 * exp(-(((up - 0.047) / 0.011) ** 2));
      patch.head.ring(
        row,
        {
          center: at(origin, frame, 0, 0.006, up),
          right: frame.right,
          ahead: frame.ahead,
          width: tall(width),
          front: tall(front),
          back: tall(back),
        },
        (angle) => tall(nose) * max(0, sin(angle)) ** 24,
      );
    });
    patch.head.smooth();
    HAIR_ROWS.forEach(([up, width, back], row) => {
      const { columns } = patch.hair;
      for (let column = 0; column < columns; column++) {
        const share = column / (columns - 1);
        const angle = HAIR_FROM + share * HAIR_TURN;
        const lock = 1 + 0.03 * sin(share * 40 + up * 60);
        const [x, y, z] = at(
          origin,
          frame,
          cos(angle) * width * lock,
          0.006 + sin(angle) * back * lock,
          up,
        );
        patch.hair.place(row, column, x, y, z);
      }
    });
    patch.hair.smooth();

    const hatFrame = mixFrames(
      frame,
      frameOf(Math.atan2(frame.ahead[0], frame.ahead[1]), -0.5),
      0.14,
    );
    const hatAt = at(origin, frame, 0, 0.002, 0.088);
    for (const [shape, rows] of [
      [patch.hat, HAT_ROWS],
      [patch.band, BAND_ROWS],
    ] as const) {
      rows.forEach(([up, radius], row) => {
        const { columns } = shape;
        for (let column = 0; column < columns; column++) {
          const angle = (column / columns) * 2 * Math.PI;
          const out = smoothstep(0.055, 0.117, radius);
          const roll = out * (0.012 * cos(angle) ** 2 - 0.006 * sin(angle));
          const pinch =
            up > 0.045 ? 0.012 * max(0, sin(angle)) * (up - 0.045) * 60 : 0;
          const [x, y, z] = at(
            hatAt,
            hatFrame,
            cos(angle) * radius * (1 - 0.06 * smoothstep(0.03, 0.06, up)),
            sin(angle) * (radius * 1.1),
            up + roll - pinch * 0.5,
          );
          shape.place(row, column, x, y, z);
        }
      });
      shape.smooth();
    }
  };

  const wearScarf = (
    { neck, pelvis }: Skeleton,
    clock: number,
    seconds: number,
  ) => {
    WRAP_ROWS.forEach(([up, radius], row) =>
      patch.wrap.ring(
        row,
        {
          center: at(neck.at, neck.frame, 0, 0.002, up - 0.3),
          right: neck.frame.right,
          ahead: neck.frame.ahead,
          width: tall(radius),
          front: tall(radius * 0.94),
          back: tall(radius * 0.94),
        },
        (angle) =>
          tall(0.0035) * sin(angle * 3 + up * 150) +
          tall(0.002) * sin(angle * 5 - up * 90),
      ),
    );
    patch.wrap.smooth();
    [patch.leftTail, patch.rightTail].forEach((tail, i) => {
      const knot = at(
        neck.at,
        neck.frame,
        -0.012 - i * 0.04,
        -0.058,
        0.012 - i * 0.006,
      );
      tails[i].blow(
        { from: knot, spine: [pelvis.at, neck.at], girth: tall(0.078) },
        clock + i * 5,
        seconds,
      );
      const { nodes } = tails[i];
      for (let row = 0; row < TAIL_ROWS; row++) {
        const next = Math.min(TAIL_ROWS - 1, row + 1);
        const before = Math.max(0, row - 1);
        const way = normalize(subtract(nodes[next], nodes[before]));
        const twist = 0.5 * sin(row * 0.5 + clock * 1.1 + i);
        const flat = normalize(
          add(neck.frame.right, neck.frame.ahead, twist * 0.7),
        );
        const across = normalize(add(flat, way, -dot(flat, way)));
        const out = cross(way, across);
        const low = row / (TAIL_ROWS - 1);
        const wide = tall(TAIL_WIDTH) * mix(0.62, 1.15, low);
        for (let column = 0; column < TAIL_COLUMNS; column++) {
          const share = 1 - (2 * column) / (TAIL_COLUMNS - 1);
          const pleat =
            tall(0.0045) * cos(share * 5 + i * 2 + low * 1.5) * (1.2 - low);
          const [x, y, z] = add(
            add(nodes[row], across, share * wide),
            out,
            pleat,
          );
          tail.place(row, column, x, y, z);
        }
      }
      tail.smooth();
    });
  };

  return {
    surface,
    threads,
    faces,
    wear(skeleton, clock, seconds) {
      wearCoat(skeleton, clock, seconds);
      const { ahead } = skeleton.neck.frame;
      wearSleeve(skeleton.arms[0], -1, ahead, [
        patch.leftSleeve,
        patch.leftHand,
        patch.leftThumb,
      ]);
      wearSleeve(skeleton.arms[1], 1, ahead, [
        patch.rightSleeve,
        patch.rightHand,
        patch.rightThumb,
      ]);
      wearBoot(skeleton.legs[0], [
        patch.leftTrouser,
        patch.leftShaft,
        patch.leftSole,
      ]);
      wearBoot(skeleton.legs[1], [
        patch.rightTrouser,
        patch.rightShaft,
        patch.rightSole,
      ]);
      wearHead(skeleton);
      wearScarf(skeleton, clock, seconds);
    },
  };
}
